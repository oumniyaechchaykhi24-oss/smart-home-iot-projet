let temperatures = [];
let heatmapVisible = false;
let connected = false;
let lastTimestamp = null;
let devicesState = {};
let updating = false;

function element(id) {
    return document.getElementById(id);
}

function setText(id, text) {
    element(id).textContent = text;
}

function setActive(id, active) {
    element(id).classList.toggle("active", active === true);
}

// Thème et horloge
function toggleTheme() {
    document.body.classList.toggle("light");
    drawChart();
}

function updateClock() {
    const now = new Date();
    setText("clock", now.toLocaleString("fr-FR"));
}

// Affichage de la carte thermique
function toggleHeatmap() {
    heatmapVisible = !heatmapVisible;

    element("heatmapLayer").classList.toggle(
        "visible", heatmapVisible
    );

    element("heatmapLegend").classList.toggle(
        "visible", heatmapVisible
    );

    setActive("heatmapButton", heatmapVisible);

    setText("heatmapButton", heatmapVisible
        ? "Masquer la carte thermique"
        : "Carte thermique"
    );
}

function updateHeatmap(temperature, heater) {
    const heat = element("temperatureHeat");

    if (typeof temperature !== "number") {
        heat.style.opacity = "0";
    } else {
        let colors;

        if (temperature < 18) {
            colors = ["#2563eb", "#38bdf8", "#67e8f9"];
        } else if (temperature < 20) {
            colors = ["#06b6d4", "#38bdf8", "#22c55e"];
        } else if (temperature <= 25) {
            colors = ["#22c55e", "#84cc16", "#06b6d4"];
        } else if (temperature <= 27) {
            colors = ["#facc15", "#fb923c", "#84cc16"];
        } else {
            colors = ["#ef4444", "#f97316", "#facc15"];
        }

        element("heatCenter").setAttribute(
            "stop-color", colors[0]
        );

        element("heatMiddle").setAttribute(
            "stop-color", colors[1]
        );

        element("heatOuter").setAttribute(
            "stop-color", colors[2]
        );

        heat.style.opacity = "1";
    }

    setActive("heaterHeat", heater);
}

// Mise à jour des équipements sur le plan
function updateHouseMap(lamp, heater, temperature, motion, door, mode) {

    setActive("mapLamp", lamp);
    setActive("lampGlow", lamp);

    setActive("mapHeater", heater);
    setActive("heatWaves", heater);

    setActive("motionRadar", motion);
    setActive("motionMarker", motion);

    setText("mapTempValue",
        temperature == null
            ? "-- °C"
            : temperature.toFixed(1) + " °C"
    );

    element("doorPanel").classList.toggle(
        "open", door === true
    );

    element("doorMarker").classList.toggle(
        "open", door === true
    );

    const intrusion = mode === "absence" && door === true;

    element("doorMarker").classList.toggle(
        "danger", intrusion
    );

    element("securityCard").classList.toggle(
        "danger", intrusion
    );

    element("securityStatus").classList.toggle(
        "danger", intrusion
    );

    if (door == null || motion == null) {
        setText("securityStatus", "En attente des capteurs");
    } else if (intrusion) {
        setText("securityStatus", "Ouverture en mode absence");
    } else if (mode === "absence") {
        setText("securityStatus", "Surveillance renforcée");
    } else if (motion === true) {
        setText("securityStatus", "Mouvement détecté");
    } else {
        setText("securityStatus", "Surveillance active");
    }

    updateHeatmap(temperature, heater);
}

// Récupération de la valeur d'un capteur
function getValue(device) {
    if (device == null) {
        return null;
    }

    if (typeof device === "object") {
        return device.value ?? null;
    }

    return device;
}

function displayState(id, value, onText, offText) {
    setText(id, value == null
        ? "--"
        : value ? onText : offText
    );

    setActive(id, value);
}

// Indicateur de confort
function updateComfort(temperature) {
    const comfort = element("comfort");

    if (temperature == null) {
        comfort.textContent = "--";
    } else if (temperature < 20) {
        comfort.textContent = "Froid";
        comfort.style.color = "#60a5fa";
    } else if (temperature <= 25) {
        comfort.textContent = "Température agréable";
        comfort.style.color = "#76977b";
    } else {
        comfort.textContent = "Chaud";
        comfort.style.color = "#d49435";
    }
}

// Animation du compteur électrique
let displayedEnergy = 0;
let targetEnergy = null;
let energyAnimation;

function animateEnergy(target) {
    if (target === targetEnergy) {
        return;
    }

    targetEnergy = target;
    cancelAnimationFrame(energyAnimation);

    if (window.matchMedia(
        "(prefers-reduced-motion: reduce)"
    ).matches) {
        displayedEnergy = target;
        setText("energy", target + " W");
        return;
    }

    const start = displayedEnergy;
    const startTime = performance.now();

    function animate(time) {
        const progress = Math.min(
            (time - startTime) / 600, 1
        );

        displayedEnergy = Math.round(
            start + (target - start) * progress
        );

        setText("energy", displayedEnergy + " W");

        if (progress < 1) {
            energyAnimation = requestAnimationFrame(animate);
        }
    }

    energyAnimation = requestAnimationFrame(animate);
}

// Estimation de la puissance électrique
function updateEnergy(lamp, heater) {
    const eco = element("eco");

    if (lamp == null || heater == null) {
        cancelAnimationFrame(energyAnimation);
        targetEnergy = null;
        setText("energy", "-- W");
        eco.textContent = "--";
        return;
    }

    let energy = 0;

    if (lamp === true) {
        energy += 10;
    }

    if (heater === true) {
        energy += 1500;
    }

    animateEnergy(energy);

    if (energy === 0) {
        eco.textContent = "Mode économique";
        eco.style.color = "#76977b";
    } else if (energy <= 10) {
        eco.textContent = "Puissance faible";
        eco.style.color = "#76977b";
    } else {
        eco.textContent = "Puissance élevée";
        eco.style.color = "#bc8a5f";
    }
}

// Récupération des données depuis Flask
async function updateDashboard() {
    if (updating) return;

    updating = true;

    try {
        const response = await fetch("/api/states", {
            cache: "no-store"
        });

        if (!response.ok) {
            throw new Error("Erreur de connexion");
        }

        const data = await response.json();
        const devices = data.devices;

        const lamp = getValue(devices.lamp);
        const heater = getValue(devices.heater);
        const temperature = getValue(devices.temperature);
        const motion = getValue(devices.motion);
        const door = getValue(devices.door);

        devicesState = {
            lamp,
            heater,
            temperature,
            motion,
            door
        };

        displayState("lamp", lamp, "ON", "OFF");
        displayState("heater", heater, "ON", "OFF");
        displayState("motion", motion, "Détecté", "Aucun");
        displayState("door", door, "Ouverte", "Fermée");

        setText("temperature",
            temperature == null
                ? "-- °C"
                : temperature.toFixed(1) + " °C"
        );

        setText("mode",
            data.mode === "absence" ? "Absence" : "Présence"
        );

        updateComfort(temperature);
        updateEnergy(lamp, heater);

        updateHouseMap(
            lamp, heater, temperature,
            motion, door, data.mode
        );

        // Ajout des nouvelles mesures au graphique
        const timestamp = devices.temperature?.timestamp;

        if (typeof temperature === "number") {
            if (!timestamp || timestamp !== lastTimestamp) {
                temperatures.push(temperature);
                lastTimestamp = timestamp;

                if (temperatures.length > 20) {
                    temperatures.shift();
                }

                drawChart();
            }
        }

        connected = true;

        setText("connection", "Connecté");
        element("connection").style.background = "#166534";

    } catch (error) {
        connected = false;

        setText("connection", "Déconnecté");
        element("connection").style.background = "#b91c1c";

        console.error(error);

    } finally {
        updating = false;
    }
}

// Envoi d'une requête POST
async function postData(url, data) {
    const response = await fetch(url, {
        method: "POST",
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify(data)
    });

    if (!response.ok) {
        throw new Error("Erreur de requête");
    }
}

// Commande des actionneurs
async function sendCommand(device, value) {
    try {
        await postData("/api/command", {
            device_id: device,
            value: value
        });

        updateDashboard();

    } catch (error) {
        alert("Impossible d'envoyer la commande.");
    }
}

function toggleDevice(device) {
    if (!connected || devicesState[device] == null) {
        alert("Équipement indisponible.");
        return;
    }

    sendCommand(device, !devicesState[device]);
}

// Changement du mode de la maison
async function changeMode(mode) {
    try {
        await postData("/api/mode", {
            mode: mode
        });

        updateDashboard();

    } catch (error) {
        alert("Impossible de changer le mode.");
    }
}

// Graphique des températures
function drawChart() {
    const canvas = element("temperatureChart");
    const ctx = canvas.getContext("2d");

    const width = canvas.width;
    const height = canvas.height;

    const style = getComputedStyle(document.body);

    const primary = style.getPropertyValue("--primary").trim();
    const secondary = style.getPropertyValue("--secondary").trim();
    const border = style.getPropertyValue("--border").trim();

    const left = 50;
    const right = width - 20;
    const top = 20;
    const bottom = height - 35;

    ctx.clearRect(0, 0, width, height);

    function getY(temp) {
        return bottom -
            ((temp - 15) / 15) * (bottom - top);
    }

    // Graduations
    ctx.lineWidth = 1;
    ctx.font = "12px Arial";
    ctx.fillStyle = secondary;
    ctx.strokeStyle = border;

    for (let temp = 15; temp <= 30; temp += 5) {
        const y = getY(temp);

        ctx.beginPath();
        ctx.moveTo(left, y);
        ctx.lineTo(right, y);
        ctx.stroke();

        ctx.fillText(temp + " °C", 5, y + 4);
    }

    if (temperatures.length === 0) {
        ctx.fillText(
            "En attente des mesures...",
            width / 2 - 80,
            height / 2
        );

        return;
    }

    const points = temperatures.map((temp, index) => ({
        x: left + index * ((right - left) / 19),
        y: getY(temp)
    }));

    // Courbe
    ctx.beginPath();
    ctx.strokeStyle = primary;
    ctx.lineWidth = 2.5;
    ctx.lineJoin = "round";

    points.forEach((point, index) => {
        if (index === 0) {
            ctx.moveTo(point.x, point.y);
        } else {
            ctx.lineTo(point.x, point.y);
        }
    });

    ctx.stroke();

    // Dernière mesure
    const last = points[points.length - 1];

    ctx.beginPath();
    ctx.arc(last.x, last.y, 4, 0, Math.PI * 2);
    ctx.fillStyle = primary;
    ctx.fill();

    ctx.fillStyle = secondary;
    ctx.fillText("Dernières mesures", width - 130, height - 8);
}

// Historique et alertes
async function updateHistory() {
    try {
        const response = await fetch("/api/history", {
            cache: "no-store"
        });

        if (!response.ok) {
            throw new Error();
        }

        const data = await response.json();

        const history = Array.isArray(data)
            ? data
            : data.history;

        const table = element("history");
        const alerts = element("alerts");

        table.replaceChildren();
        alerts.replaceChildren();

        const names = {
            lamp: "Éclairage",
            heater: "Chauffage",
            temperature: "Température",
            motion: "Mouvement",
            door: "Porte",
            home: "Maison"
        };

        const types = {
            state: "État",
            command: "Commande",
            automation: "Automatisation",
            alert: "Alerte",
            mode: "Mode"
        };

        history.forEach(event => {
            let value = event.value;

            try {
                value = JSON.parse(value);
            } catch (error) {
                value = event.value;
            }

            if (value === true) value = "Actif";
            if (value === false) value = "Inactif";

            if (typeof value === "object") {
                value = JSON.stringify(value);
            }

            const date = new Date(
                event.timestamp
            ).toLocaleString("fr-FR");

            const row = table.insertRow();

            const values = [
                date,
                names[event.device_id] || event.device_id,
                types[event.type] || event.type,
                value
            ];

            values.forEach(value => {
                row.insertCell().textContent = value;
            });

            if (event.type === "alert") {
                const message = document.createElement("p");
                message.textContent = value + " — " + date;
                alerts.appendChild(message);
            }
        });

        if (alerts.children.length === 0) {
            alerts.textContent = "Aucune alerte récente.";
        }

    } catch (error) {
        console.error("Erreur de chargement de l'historique");
    }
}

// Commande du plan avec le clavier
document.querySelectorAll(".map-device").forEach(device => {
    device.addEventListener("keydown", event => {
        if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            device.dispatchEvent(new MouseEvent("click"));
        }
    });
});

// Actualisation automatique
updateClock();
updateDashboard();
updateHistory();
drawChart();

setInterval(updateClock, 1000);
setInterval(updateDashboard, 2000);
setInterval(updateHistory, 5000);