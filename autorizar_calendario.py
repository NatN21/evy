import os
from pathlib import Path

from google_auth_oauthlib.flow import InstalledAppFlow

PASTA = Path(__file__).parent / "dados" / "google"
ESCOPOS = ["https://www.googleapis.com/auth/calendar.readonly"]

fluxo = InstalledAppFlow.from_client_secrets_file(
    PASTA / "client_secret.json", ESCOPOS
)
credenciais = fluxo.run_local_server(
    host="localhost",
    port=8080,
    open_browser=False,
    access_type="offline",
    prompt="consent",
)

token = PASTA / "token.json"
token.write_text(credenciais.to_json(), encoding="utf-8")
os.chmod(token, 0o600)
print("Autorizado. Token salvo em", token)
