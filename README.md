# Smart Home IoT

Projet de Cloud Computing et IoT - S5
Réalisé par : oumnya ECHCHAIKHI
Année universitaire : 2026/2027

## Présentation

Ce projet consiste à simuler une maison connectée sans utiliser de matériel physique.

J'ai utilisé Python pour simuler les équipements et MQTT pour assurer la communication entre les différents composants. Une interface web permet de consulter les données des capteurs et de contrôler les actionneurs.

## Fonctionnalités

La maison contient cinq équipements virtuels :

- Une lampe
- Un chauffage
- Un capteur de température
- Un détecteur de mouvement
- Un capteur de porte

L'interface permet de contrôler la lampe et le chauffage, de visualiser les états des capteurs sur un plan interactif et de consulter l'historique des événements.

J'ai également ajouté une carte thermique simulée, un graphique de température, une estimation de la puissance électrique et deux thèmes (clair et sombre).

Deux automatisations sont mises en place :

- Mode présence : la lampe s'allume automatiquement lors d'une nouvelle détection de mouvement si elle est éteinte.
- Mode absence : une alerte est générée lorsqu'une ouverture de porte est détectée.

## Technologies utilisées

- Python
- MQTT (Eclipse Mosquitto)
- Flask
- SQLite
- HTML, CSS et JavaScript
- Docker Compose

## Architecture

Le projet contient quatre services :

- simulator : simulation des équipements et exécution des commandes.
- mosquitto : broker MQTT.
- gateway : validation et transmission des messages.
- platform : traitement des données, automatisations, stockage et interface web.

Les services communiquent via MQTT en utilisant des messages JSON.

Exemple :

```json
{
    "device_id": "temperature",
    "timestamp": "2026-12-15T01:00:00Z",
    "value": 22.5
}
```

Les topics MQTT utilisés sont :

```text
smarthome/devices/{device_id}/state
smarthome/devices/{device_id}/command
smarthome/platform/{device_id}/state
smarthome/platform/{device_id}/command
```

Après l'envoi d'une commande, l'interface affiche l'état réellement retourné par le simulateur.

## Structure du projet

```text
smart-home-iot/
├── simulator/
├── gateway/
├── platform/
├── mosquitto/
├── docker-compose.yml
├── .env.example
├── .gitignore
└── README.md
```

## Installation

### Prérequis

Docker Desktop doit être installé et démarré.

Les commandes suivantes sont exécutées dans PowerShell, depuis le dossier du projet.

### Configuration

Créer le fichier .env :

```powershell
Copy-Item .env.example .env
```

Modifier les identifiants et les mots de passe dans ce fichier.

Créer le fichier de mots de passe Mosquitto :

```powershell
docker run --rm -it -v "${PWD}/mosquitto:/mosquitto/config" eclipse-mosquitto:2 mosquitto_passwd -c /mosquitto/config/passwords smarthome
```

Le nom d'utilisateur et le mot de passe doivent correspondre à MQTT_USER et MQTT_PASSWORD dans le fichier .env.

Configurer les permissions :

```powershell
docker run --rm --user root -v "${PWD}/mosquitto:/mosquitto/config" --entrypoint sh eclipse-mosquitto:2 -c "chown mosquitto:mosquitto /mosquitto/config/passwords && chmod 600 /mosquitto/config/passwords"
```

### Lancement

```powershell
docker compose up -d --build
```

Pour vérifier que les services sont démarrés :

```powershell
docker compose ps
```

Ouvrir le navigateur à l'adresse suivante :

http://localhost:5000

Se connecter avec les identifiants WEB_USER et WEB_PASSWORD définis dans le fichier .env.

### Arrêt

```powershell
docker compose down
```

Ne pas utiliser l'option -v pour conserver les données de la base.

## Sécurité et stockage

L'accès au broker MQTT et à l'interface web nécessite une authentification.

Les messages invalides sont rejetés par la passerelle. Les fichiers contenant les mots de passe ne sont pas publiés sur GitHub.

Les états, les commandes et les événements sont enregistrés dans SQLite. Un volume Docker permet de conserver l'historique après le redémarrage des conteneurs.

## Tests

Les tests suivants ont été effectués :

| Test | Résultat |
|---|---|
| Commande de la lampe | OK |
| Commande du chauffage | OK |
| Allumage automatique en mode présence | OK |
| Alerte en mode absence | OK |
| Actualisation des données | OK |
| Conservation de l'historique après redémarrage | OK |
| Rejet d'un message JSON invalide | OK |
| Connexion MQTT sans authentification | Refusée |

Pour tester les automatisations, sélectionner le mode correspondant et attendre une nouvelle détection de mouvement ou une ouverture de porte.

Pour tester la persistance, arrêter puis relancer les conteneurs et vérifier l'historique.

Les logs de la passerelle peuvent être consultés avec :

```powershell
docker compose logs gateway
```

## Limites du projet

Les équipements sont virtuels et l'application fonctionne localement. La carte thermique et la puissance électrique sont des estimations.

Le mode présence/absence est réinitialisé au redémarrage de la plateforme. Les communications ne sont pas chiffrées.

Par la suite, le projet pourrait être amélioré en utilisant de vrais capteurs, en ajoutant des notifications et en déployant l'application sur le Cloud.