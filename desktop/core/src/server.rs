//! Local HTTP server for OBS, on 127.0.0.1 only. Same addresses as Holocom 0.8.

use crate::engine::Engine;
use std::{fs, io, io::Read, sync::Arc, thread};
use tiny_http::{Header, Method, Request, Response, Server};

const DEFAULT_OVERLAY: &str = include_str!("overlay.html");

pub struct Answer {
    pub status: u16,
    pub kind: &'static str,
    pub body: Vec<u8>,
}

fn json(status: u16, value: &impl serde::Serialize) -> Answer {
    Answer { status, kind: "application/json", body: serde_json::to_vec(value).unwrap_or_default() }
}
fn refused() -> Answer {
    json(403, &serde_json::json!({ "error": "Request refused." }))
}

/// The parts of a request that decide the answer.
#[derive(Default)]
pub struct Call<'a> {
    pub post: bool,
    pub url: &'a str,
    pub host: &'a str,
    pub origin: Option<&'a str>,
    pub content_type: &'a str,
    pub body: &'a str,
}

pub fn answer(engine: &Engine, call: &Call) -> Answer {
    // A web page can reach 127.0.0.1 through a domain it controls, but then the Host header is its own.
    let local = call.host.strip_prefix("127.0.0.1").or(call.host.strip_prefix("localhost"));
    if !local.is_some_and(|port| port.is_empty() || port.starts_with(':')) {
        return refused();
    }
    let (path, query) = call.url.split_once('?').unwrap_or((call.url, ""));
    match (call.post, path) {
        (false, "/api/health") => json(200, &serde_json::json!({ "ok": true })),
        (false, "/api/state") => json(200, &engine.snapshot()),
        (false, "/api/say") => json(200, &serde_json::json!({ "bubble": engine.bubble() })),
        (true, "/api/say") => {
            // A page of another site cannot send JSON here without a preflight, which is never granted.
            let same_origin = call.origin.is_none_or(|origin| origin.strip_prefix("http://") == Some(call.host));
            if !same_origin || !call.content_type.starts_with("application/json") {
                return refused();
            }
            let body: serde_json::Value = serde_json::from_str(call.body).unwrap_or_default();
            if body["text"].as_str().is_some_and(|text| engine.say(text)) {
                json(200, &serde_json::json!({ "sent": true }))
            } else {
                json(400, &serde_json::json!({ "error": "Write a message first." }))
            }
        }
        (false, "/api/game-icon") => match query.strip_prefix("name=").and_then(|name| engine.icon(name)) {
            Some(png) => Answer { status: 200, kind: "image/png", body: png },
            None => json(404, &serde_json::json!({ "error": "Game icon not found." })),
        },
        // The streamer's own overlay.html always wins over the one included in Holocom.
        (false, "/overlay") => {
            let own = fs::read(engine.dir().join("overlay.html"));
            Answer { status: 200, kind: "text/html; charset=utf-8", body: own.unwrap_or_else(|_| DEFAULT_OVERLAY.into()) }
        }
        _ => json(404, &serde_json::json!({ "error": "Not found." })),
    }
}

fn handle(engine: &Engine, mut request: Request) {
    let header = |name: &str| {
        request.headers().iter().find(|item| item.field.as_str().as_str().eq_ignore_ascii_case(name)).map(|item| item.value.as_str().to_owned())
    };
    let (host, origin, content_type) = (header("Host").unwrap_or_default(), header("Origin"), header("Content-Type").unwrap_or_default());
    let mut body = String::new();
    let _ = request.as_reader().take(4096).read_to_string(&mut body);
    let url = request.url().to_owned();
    let result = if matches!(request.method(), Method::Get | Method::Post) {
        let post = request.method() == &Method::Post;
        answer(engine, &Call { post, url: &url, host: &host, origin: origin.as_deref(), content_type: &content_type, body: &body })
    } else {
        json(405, &serde_json::json!({ "error": "Method not allowed." }))
    };
    let mut response = Response::from_data(result.body).with_status_code(result.status);
    for (name, value) in [("Content-Type", result.kind), ("Cache-Control", "no-store"), ("X-Content-Type-Options", "nosniff")] {
        if let Ok(header) = Header::from_bytes(name, value) {
            response.add_header(header);
        }
    }
    let _ = request.respond(response);
}

pub fn start(engine: &Engine, port: u16) -> io::Result<u16> {
    let server = Arc::new(Server::http(("127.0.0.1", port)).map_err(io::Error::other)?);
    let port = server.server_addr().to_ip().map_or(port, |address| address.port());
    for _ in 0..3 {
        let (server, engine) = (server.clone(), engine.clone());
        thread::spawn(move || {
            while let Ok(request) = server.recv() {
                handle(&engine, request);
            }
        });
    }
    Ok(port)
}
