import Foundation
import Network

/// Serves only the app's bundled assets. The listener never binds to a LAN address.
final class LocalWebServer {
    private let root: URL
    private let queue = DispatchQueue(label: "app.winterwish.web-assets")
    private var listener: NWListener?
    private let headerLimit = 16_384
    private let preferredPort: UInt16 = 58438

    init(root: URL) {
        self.root = root.resolvingSymlinksInPath().standardizedFileURL
    }

    func start(completion: @escaping (Result<URL, Error>) -> Void) {
        queue.async {
            self.start(port: self.preferredPort, completion: completion)
        }
    }

    private func start(port: UInt16, completion: @escaping (Result<URL, Error>) -> Void) {
        do {
            let options = NWParameters.tcp
            guard let requestedPort = NWEndpoint.Port(rawValue: port) else {
                deliver(.failure(ServerError.cannotResolveAddress), to: completion)
                return
            }
            options.requiredLocalEndpoint = .hostPort(host: "127.0.0.1", port: requestedPort)
            let current = try NWListener(using: options)
            listener = current
            current.newConnectionHandler = { [weak self, weak current] connection in
                guard let self, let port = current?.port else {
                    connection.cancel()
                    return
                }
                self.accept(connection, port: port.rawValue)
            }
            current.stateUpdateHandler = { [weak self, weak current] state in
                guard let self, let current else { return }
                switch state {
                case .ready:
                    current.stateUpdateHandler = nil
                    guard let port = current.port?.rawValue,
                          let url = URL(string: "http://localhost:\(port)/index.html") else {
                        current.cancel()
                        self.deliver(.failure(ServerError.cannotResolveAddress), to: completion)
                        return
                    }
                    self.deliver(.success(url), to: completion)
                case .failed(let error), .waiting(let error):
                    current.stateUpdateHandler = nil
                    current.cancel()
                    self.retryOrFinish(error, port: port, completion: completion)
                default:
                    break
                }
            }
            current.start(queue: queue)
        } catch {
            retryOrFinish(error, port: port, completion: completion)
        }
    }

    private func retryOrFinish(_ error: Error, port: UInt16, completion: @escaping (Result<URL, Error>) -> Void) {
        if port == preferredPort, let networkError = error as? NWError,
           case .posix(.EADDRINUSE) = networkError {
            start(port: 0, completion: completion)
        } else {
            deliver(.failure(error), to: completion)
        }
    }

    private func deliver(_ result: Result<URL, Error>, to completion: @escaping (Result<URL, Error>) -> Void) {
        DispatchQueue.main.async { completion(result) }
    }

    private func accept(_ connection: NWConnection, port: UInt16) {
        connection.start(queue: queue)
        queue.asyncAfter(deadline: .now() + 10) { connection.cancel() }
        receive(on: connection, port: port, pending: Data())
    }

    private func receive(on connection: NWConnection, port: UInt16, pending: Data) {
        connection.receive(minimumIncompleteLength: 1, maximumLength: headerLimit) { [weak self] chunk, _, done, error in
            guard let self, error == nil, let chunk else {
                connection.cancel()
                return
            }
            var data = pending
            data.append(chunk)
            guard data.count <= self.headerLimit else {
                self.respond(on: connection, status: "431 Request Header Fields Too Large")
                return
            }
            if let end = data.range(of: Data([13, 10, 13, 10])) {
                self.handle(Data(data[..<end.lowerBound]), on: connection, port: port)
            } else if done {
                connection.cancel()
            } else {
                self.receive(on: connection, port: port, pending: data)
            }
        }
    }

    private func handle(_ header: Data, on connection: NWConnection, port: UInt16) {
        guard let request = String(data: header, encoding: .utf8) else {
            respond(on: connection, status: "400 Bad Request")
            return
        }
        let lines = request.components(separatedBy: "\r\n")
        let parts = lines[0].split(separator: " ")
        let hosts = lines.dropFirst().compactMap { line -> String? in
            let pair = line.split(separator: ":", maxSplits: 1)
            guard pair.count == 2, pair[0].lowercased() == "host" else { return nil }
            return pair[1].trimmingCharacters(in: .whitespaces).lowercased()
        }
        let expectedHosts = ["localhost:\(port)", "127.0.0.1:\(port)"]
        guard parts.count == 3, parts[2] == "HTTP/1.1",
              hosts.count == 1, expectedHosts.contains(hosts[0]) else {
            respond(on: connection, status: "400 Bad Request")
            return
        }
        guard parts[0] == "GET" || parts[0] == "HEAD" else {
            respond(on: connection, status: "405 Method Not Allowed", extraHeaders: "Allow: GET, HEAD\r\n")
            return
        }
        guard let resource = asset(at: String(parts[1])),
              let bytes = try? Data(contentsOf: resource, options: .mappedIfSafe) else {
            respond(on: connection, status: "404 Not Found")
            return
        }
        respond(on: connection, status: "200 OK", body: bytes, type: mimeType(for: resource),
                sendBody: parts[0] == "GET")
    }

    private func asset(at target: String) -> URL? {
        guard target.hasPrefix("/"),
              let path = target.components(separatedBy: "?")[0].removingPercentEncoding,
              !path.contains("\0"), !path.contains("\\") else { return nil }
        let components = path.split(separator: "/").map(String.init)
        guard components.allSatisfy({ !$0.hasPrefix(".") }) else { return nil }
        let candidate = (components.isEmpty ? ["index.html"] : components)
            .reduce(root) { $0.appendingPathComponent($1) }
            .resolvingSymlinksInPath().standardizedFileURL
        guard candidate.path.hasPrefix(root.path + "/"),
              (try? candidate.resourceValues(forKeys: [.isRegularFileKey]).isRegularFile) == true else {
            return nil
        }
        return candidate
    }

    private func mimeType(for resource: URL) -> String {
        switch resource.pathExtension.lowercased() {
        case "html": return "text/html; charset=utf-8"
        case "js", "mjs": return "text/javascript; charset=utf-8"
        case "css": return "text/css; charset=utf-8"
        case "png": return "image/png"
        case "wasm": return "application/wasm"
        default: return "application/octet-stream"
        }
    }

    private func respond(on connection: NWConnection, status: String, body: Data = Data(),
                         type: String = "text/plain; charset=utf-8", sendBody: Bool = true, extraHeaders: String = "") {
        let policy = "default-src 'self'; script-src 'self' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; media-src 'self' blob:; connect-src 'self'; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
        let header = "HTTP/1.1 \(status)\r\nContent-Type: \(type)\r\nContent-Length: \(body.count)\r\nConnection: close\r\nX-Content-Type-Options: nosniff\r\nContent-Security-Policy: \(policy)\r\n\(extraHeaders)\r\n"
        if sendBody && !body.isEmpty {
            connection.send(content: Data(header.utf8), isComplete: false, completion: .contentProcessed { error in
                guard error == nil else {
                    connection.cancel()
                    return
                }
                connection.send(content: body, completion: .contentProcessed { _ in connection.cancel() })
            })
        } else {
            connection.send(content: Data(header.utf8), completion: .contentProcessed { _ in connection.cancel() })
        }
    }

    private enum ServerError: LocalizedError {
        case cannotResolveAddress

        var errorDescription: String? { "无法取得本机资源服务的地址。" }
    }
}
