"""Avvia il sito in locale: http://localhost:5180
Su Windows il server standard di Python a volte manda i file .js come testo:
il browser allora non esegue i moduli (la pizza 3D vera) e resta quella vecchia.
Qui i tipi sono fissati a mano."""
import http.server, mimetypes, os, socketserver, webbrowser
mimetypes.add_type('text/javascript', '.js')
mimetypes.add_type('text/javascript', '.mjs')
mimetypes.add_type('text/css', '.css')
mimetypes.add_type('model/gltf-binary', '.glb')
mimetypes.add_type('image/webp', '.webp')
os.chdir(os.path.dirname(os.path.abspath(__file__)))
class H(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map,
                      '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
                      '.glb': 'model/gltf-binary', '.webp': 'image/webp'}
    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache')
        super().end_headers()
PORT = 5180
with socketserver.TCPServer(('127.0.0.1', PORT), H) as s:
    print(f'Sito su http://localhost:{PORT}  (chiudi questa finestra per fermarlo)')
    webbrowser.open(f'http://localhost:{PORT}')
    s.serve_forever()
