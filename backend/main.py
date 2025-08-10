from fastapi import FastAPI, WebSocket
import requests
import asyncio
import json

app = FastAPI()

@app.get("/ping")
def ping():
    return {"status": "ok"}

# WebSocket для реального времени
@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await websocket.accept()
    while True:
        # Получаем курс BTC с CoinGecko
        data = requests.get(
            "https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=usd"
        ).json()
        await websocket.send_text(json.dumps(data))
        await asyncio.sleep(5)