import os
import json
import time
import random
from datetime import datetime, timezone
import paho.mqtt.client as mqtt

# Configuration MQTT
HOST = os.getenv("MQTT_HOST", "mosquitto")
PORT = int(os.getenv("MQTT_PORT", "1883"))
USER = os.environ["MQTT_USER"]
PASSWORD = os.environ["MQTT_PASSWORD"]

# Etat initial des équipements
devices = {
    "lamp": False,
    "heater": False,
    "temperature": 22.0,
    "motion": False,
    "door": False
}


# Publication des données
def publish_state(device_id):
    message = {
        "device_id": device_id,
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "value": devices[device_id]
    }

    client.publish(
        f"smarthome/devices/{device_id}/state",
        json.dumps(message),
        qos=1
    )

    print("Etat envoyé :", message)


# Connexion au broker MQTT
def on_connect(client, userdata, flags, reason_code, properties):
    if reason_code == 0:
        print("Connexion MQTT réussie")
        client.subscribe("smarthome/devices/+/command", qos=1)
    else:
        print("Erreur de connexion :", reason_code)


# Réception des commandes
def on_message(client, userdata, msg):
    try:
        device_id = msg.topic.split("/")[2]
        data = json.loads(msg.payload.decode())

        if device_id not in ["lamp", "heater"]:
            raise ValueError("Actionneur inconnu")

        if not isinstance(data["value"], bool):
            raise ValueError("Valeur invalide")

        devices[device_id] = data["value"]

        print("Commande reçue :", device_id, data["value"])

        publish_state(device_id)

    except (ValueError, KeyError, TypeError) as error:
        print("Commande invalide :", error)


# Configuration du client
client = mqtt.Client(
    mqtt.CallbackAPIVersion.VERSION2,
    client_id="smart-home-simulator"
)

client.username_pw_set(USER, PASSWORD)
client.on_connect = on_connect
client.on_message = on_message

client.connect_async(HOST, PORT, 60)
client.loop_start()

# Simulation continue
while True:

    if devices["heater"]:
        devices["temperature"] += 0.3
    else:
        devices["temperature"] += random.uniform(-0.3, 0.1)

    devices["temperature"] = round(
        max(15, min(30, devices["temperature"])), 1
    )

    devices["motion"] = random.random() < 0.3
    devices["door"] = random.random() < 0.15

    for device_id in devices:
        publish_state(device_id)

    time.sleep(5)
    