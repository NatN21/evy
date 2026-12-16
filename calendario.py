import json
from datetime import datetime, timedelta
from pathlib import Path

import requests

import tempo

PASTA = Path(__file__).parent / "dados" / "google"
TOKEN = PASTA / "token.json"
CLIENT_SECRET = PASTA / "client_secret.json"
CALENDARIO = "primary"
TIMEOUT = 15


class CalendarioNaoConfigurado(Exception):
    pass


def _carregar_json(caminho):
    return json.loads(caminho.read_text(encoding="utf-8"))


def _salvar_token(dados):
    TOKEN.write_text(json.dumps(dados, ensure_ascii=False, indent=2), encoding="utf-8")


def _client_info():
    if not CLIENT_SECRET.exists():
        raise CalendarioNaoConfigurado("client_secret.json não encontrado.")
    info = _carregar_json(CLIENT_SECRET)
    return info.get("installed") or info.get("web") or {}


def _obter_token():
    if not TOKEN.exists():
        raise CalendarioNaoConfigurado("Calendário não autorizado (token ausente).")
    dados = _carregar_json(TOKEN)
    acesso = dados.get("token") or dados.get("access_token")
    expiry = dados.get("expiry")
    expirado = False
    if expiry:
        try:
            exp = datetime.fromisoformat(expiry.replace("Z", "+00:00"))
            expirado = exp <= datetime.now(exp.tzinfo or tempo.FUSO) + timedelta(minutes=2)
        except Exception:
            expirado = False
    if acesso and not expirado:
        return acesso

    refresh = dados.get("refresh_token")
    if not refresh:
        raise CalendarioNaoConfigurado("Token sem refresh_token; autorize novamente.")
    client = _client_info()
    resp = requests.post(
        dados.get("token_uri") or client.get("token_uri") or "https://oauth2.googleapis.com/token",
        data={
            "client_id": dados.get("client_id") or client.get("client_id"),
            "client_secret": dados.get("client_secret") or client.get("client_secret"),
            "refresh_token": refresh,
            "grant_type": "refresh_token",
        },
        timeout=TIMEOUT,
    )
    if resp.status_code != 200:
        raise CalendarioNaoConfigurado("Falha ao renovar token do calendário.")
    novo = resp.json()
    dados["token"] = novo.get("access_token")
    dados["access_token"] = novo.get("access_token")
    if novo.get("refresh_token"):
        dados["refresh_token"] = novo["refresh_token"]
    if novo.get("expires_in"):
        exp = datetime.utcnow() + timedelta(seconds=int(novo["expires_in"]))
        dados["expiry"] = exp.isoformat() + "Z"
    _salvar_token(dados)
    return dados["token"]


def _api_get(path, params):
    token = _obter_token()
    resp = requests.get(
        f"https://www.googleapis.com/calendar/v3{path}",
        params=params,
        headers={"Authorization": f"Bearer {token}"},
        timeout=TIMEOUT,
    )
    if resp.status_code == 401:
        # tenta renovar forçado uma vez
        if TOKEN.exists():
            dados = _carregar_json(TOKEN)
            dados["expiry"] = "2000-01-01T00:00:00Z"
            _salvar_token(dados)
        token = _obter_token()
        resp = requests.get(
            f"https://www.googleapis.com/calendar/v3{path}",
            params=params,
            headers={"Authorization": f"Bearer {token}"},
            timeout=TIMEOUT,
        )
    resp.raise_for_status()
    return resp.json()


def listar_proximos(dias=7, limite=10):
    if not TOKEN.exists():
        raise CalendarioNaoConfigurado("Calendário não autorizado.")
    agora = tempo.agora()
    fim = agora + timedelta(days=max(1, min(int(dias), 30)))
    dados = _api_get(
        f"/calendars/{CALENDARIO}/events",
        {
            "timeMin": agora.isoformat(),
            "timeMax": fim.isoformat(),
            "singleEvents": "true",
            "orderBy": "startTime",
            "maxResults": max(1, min(int(limite), 20)),
        },
    )
    eventos = []
    for item in dados.get("items", []):
        inicio = item.get("start", {})
        fim_evt = item.get("end", {})
        eventos.append(
            {
                "id": item.get("id"),
                "titulo": item.get("summary") or "(sem título)",
                "inicio": inicio.get("dateTime") or inicio.get("date"),
                "fim": fim_evt.get("dateTime") or fim_evt.get("date"),
                "local": item.get("location") or "",
                "descricao": (item.get("description") or "").strip(),
                "dia_inteiro": bool(inicio.get("date")),
            }
        )
    return eventos


def resumo_proximos(dias=7, limite=10):
    try:
        eventos = listar_proximos(dias=dias, limite=limite)
    except CalendarioNaoConfigurado as e:
        return f"Calendário indisponível: {e}"
    except Exception as e:
        return f"Não consegui consultar o calendário agora ({e})."
    if not eventos:
        return f"Não há eventos no calendário nos próximos {int(dias)} dias."
    linhas = []
    for ev in eventos:
        if ev["dia_inteiro"]:
            quando = ev["inicio"]
        else:
            try:
                dt = datetime.fromisoformat(ev["inicio"])
                quando = f"{tempo.DIAS[dt.weekday()]}, {dt:%d/%m/%Y} {dt:%H:%M}"
            except Exception:
                quando = ev["inicio"]
        local = f" — {ev['local']}" if ev["local"] else ""
        linhas.append(f"- {quando}: {ev['titulo']}{local}")
    return "Próximos eventos do calendário:\n" + "\n".join(linhas)
