import os
import json
import math
from datetime import datetime
import paho.mqtt.client as mqtt

# Configuration MQTT
HOST = os.getenv("MQTT_HOST", "mosquitto")
PORT = int(os.getenv("MQTT_PORT", "1883"))
USER = os.environ["MQTT_USER"]
PASSWORD = os.environ["MQTT_PASSWORD"]

DEVICES = ["lamp", "heater", "temperature", "motion", "door"]
ACTUATORS = ["lamp", "heater"]


# Connexion au broker
def on_connect(client, userdata, flags, reason_code, properties):
    if reason_code == 0:
        print("Gateway connectée à MQTT")

        client.subscribe("smarthome/devices/+/state", qos=1)
        client.subscribe("smarthome/platform/+/command", qos=1)
    else:
        print("Erreur de connexion :", reason_code)


# Traitement des messages
def on_message(client, userdata, msg):
    try:
        data = json.loads(msg.payload.decode())
        parts = msg.topic.split("/")
        device_id = parts[2]

        # Traitement des états
        if parts[1] == "devices":

            if device_id not in DEVICES:
                raise ValueError("Equipement inconnu")

            if data["device_id"] != device_id:
                raise ValueError("Identifiant incorrect")

            datetime.fromisoformat(data["timestamp"])

            value = data["value"]

            if device_id == "temperature":
                if type(value) not in (int, float):
                    raise ValueError("Temperature invalide")

                if not math.isfinite(value) or not -20 <= value <= 60:
                    raise ValueError("Temperature hors limites")

                data["value"] = round(value, 1)

            elif not isinstance(value, bool):
                raise ValueError("Etat invalide")

            client.publish(
                f"smarthome/platform/{device_id}/state",
                json.dumps(data),
                qos=1
            )

            print("Donnee valide transmise :", data)

        # Transmission des commandes
        elif parts[1] == "platform":

            if device_id not in ACTUATORS:
                raise ValueError("Actionneur inconnu")

            if data["device_id"] != device_id:
                raise ValueError("Identifiant incorrect")

            datetime.fromisoformat(data["timestamp"])

            if not isinstance(data["value"], bool):
                raise ValueError("Commande invalide")

            client.publish(
                f"smarthome/devices/{device_id}/command",
                json.dumps(data),
                qos=1
            )

            print("Commande transmise :", data)

    except (ValueError, KeyError, TypeError, IndexError) as error:
        print("Message rejete :", error)


# Configuration du client MQTT
client = mqtt.Client(
    mqtt.CallbackAPIVersion.VERSION2,
    client_id="smart-home-gateway"
)

client.username_pw_set(USER, PASSWORD)
client.on_connect = on_connect
client.on_message = on_message

client.connect_async(HOST, PORT, 60)
client.loop_forever()