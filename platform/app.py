import os
import json
import sqlite3
import threading
import hmac
from datetime import datetime, timezone

import paho.mqtt.client as mqtt
from flask import Flask, request, jsonify, Response, render_template

app = Flask(__name__)

# Configuration
HOST = os.getenv("MQTT_HOST", "mosquitto")
PORT = int(os.getenv("MQTT_PORT", "1883"))
USER = os.environ["MQTT_USER"]
PASSWORD = os.environ["MQTT_PASSWORD"]

WEB_USER = os.environ["WEB_USER"]
WEB_PASSWORD = os.environ["WEB_PASSWORD"]

DB_PATH = "/data/smarthome.db"

states = {}
mode = "presence"
lock = threading.RLock()


def timestamp():
    return datetime.now(timezone.utc).isoformat()


# Authentification Web
@app.before_request
def authenticate():
    auth = request.authorization

    if (
        auth
        and hmac.compare_digest(auth.username or "", WEB_USER)
        and hmac.compare_digest(auth.password or "", WEB_PASSWORD)
    ):
        return None

    return Response(
        "Authentification requise",
        401,
        {"WWW-Authenticate": 'Basic realm="Smart Home"'}
    )


# Initialisation de SQLite
def init_db():
    os.makedirs("/data", exist_ok=True)

    with sqlite3.connect(DB_PATH) as conn:
        conn.execute("""
            CREATE TABLE IF NOT EXISTS history (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                device_id TEXT,
                type TEXT,
                value TEXT,
                timestamp TEXT
            )
        """)


def save_event(device_id, event_type, value):
    with sqlite3.connect(DB_PATH) as conn:
        conn.execute("""
            INSERT INTO history
            (device_id, type, value, timestamp)
            VALUES (?, ?, ?, ?)
        """, (
            device_id,
            event_type,
            json.dumps(value),
            timestamp()
        ))


# Envoi des commandes
def send_command(device_id, value):
    message = {
        "device_id": device_id,
        "timestamp": timestamp(),
        "value": value
    }

    result = client.publish(
        f"smarthome/platform/{device_id}/command",
        json.dumps(message),
        qos=1
    )

    if result.rc != mqtt.MQTT_ERR_SUCCESS:
        return False

    save_event(device_id, "command", value)
    print("Commande envoyee :", message)
    return True


# Connexion MQTT
def on_connect(client, userdata, flags,
               reason_code, properties):

    if reason_code == 0:
        print("Plateforme connectee a MQTT")
        client.subscribe(
            "smarthome/platform/+/state",
            qos=1
        )


# Reception et automatisations
def on_message(client, userdata, msg):
    try:
        data = json.loads(msg.payload.decode())

        device_id = data["device_id"]
        value = data["value"]

        with lock:
            previous = states.get(device_id)
            states[device_id] = value

            save_event(device_id, "state", value)

            # Scenario 1 : presence
            if (
                mode == "presence"
                and device_id == "motion"
                and value is True
                and previous is not True
                and states.get("lamp") is not True
            ):
                send_command("lamp", True)

                save_event(
                    "lamp",
                    "automation",
                    "Presence detectee"
                )

            # Scenario 2 : absence
            if (
                mode == "absence"
                and device_id == "door"
                and value is True
                and previous is not True
            ):
                save_event(
                    "door",
                    "alert",
                    "Intrusion detectee"
                )

                print("ALERTE : porte ouverte !")

    except (ValueError, KeyError, TypeError,
            sqlite3.Error) as error:
        print("Erreur :", error)


# API : etats des equipements
@app.get("/api/states")
def get_states():
    with lock:
        return jsonify({
            "mode": mode,
            "devices": states
        })


# API : commande manuelle
@app.post("/api/command")
def command():
    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({"error": "JSON invalide"}), 400

    device_id = data.get("device_id")
    value = data.get("value")

    if device_id not in ["lamp", "heater"]:
        return jsonify({"error": "Actionneur invalide"}), 400

    if not isinstance(value, bool):
        return jsonify({"error": "Valeur invalide"}), 400

    if not send_command(device_id, value):
        return jsonify({"error": "MQTT indisponible"}), 503

    return jsonify({"success": True})


# API : changement de mode
@app.post("/api/mode")
def change_mode():
    global mode

    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({"error": "JSON invalide"}), 400

    new_mode = data.get("mode")

    if new_mode not in ["presence", "absence"]:
        return jsonify({"error": "Mode invalide"}), 400

    with lock:
        mode = new_mode
        save_event("home", "mode", mode)

    return jsonify({"mode": mode})


# API : historique
@app.get("/api/history")
def history():
    with sqlite3.connect(DB_PATH) as conn:
        conn.row_factory = sqlite3.Row

        rows = conn.execute("""
            SELECT * FROM history
            ORDER BY id DESC
            LIMIT 100
        """).fetchall()

    return jsonify([dict(row) for row in rows])

# Interface graphique
@app.get("/")
def dashboard():
    return render_template("index.html")

# Demarrage
init_db()

client = mqtt.Client(
    mqtt.CallbackAPIVersion.VERSION2,
    client_id="smart-home-platform"
)

client.username_pw_set(USER, PASSWORD)
client.on_connect = on_connect
client.on_message = on_message

client.connect_async(HOST, PORT, 60)
client.loop_start()

app.run(host="0.0.0.0", port=5000)