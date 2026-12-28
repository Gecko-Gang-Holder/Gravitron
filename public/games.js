const GAMES_REPO = "GeckoGangNetwork/GravitronGameAssets";
const GAMES_BRANCH = "main";

const GAMES_API = `https://api.github.com/repos/${GAMES_REPO}`;
const GAMES_CDN = `https://raw.githack.com/${GAMES_REPO}/${GAMES_BRANCH}`;

const gamesGrid = document.getElementById("games-container");
const gameTemplate = document.getElementById("game-card-template");

const FALLBACK_IMAGE = "images/GravitronSmallnobg.png";

const imageCache = new Map();

if (!gamesGrid || !gameTemplate) {
    console.error("Gravitron Games: Missing games container or card template.");
} else {
    gamesGrid.style.display = "grid";
    gamesGrid.style.gridTemplateColumns = "repeat(auto-fill, minmax(300px, 1fr))";
    gamesGrid.style.justifyItems = "center";
    gamesGrid.style.alignItems = "start";
    gamesGrid.style.gap = "20px";

    const status = document.createElement("p");
    status.textContent = "Loading games...";
    status.style.cssText = `
        grid-column: 1 / -1;
        text-align: center;
        color: #8a8a8a;
        font-family: monospace;
        padding: 24px;
    `;

    gamesGrid.appendChild(status);

    function formatGameName(name) {
        return name
            .replace(/[-_]+/g, " ")
            .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
            .replace(/\s+/g, " ")
            .replace(/\b\w/g, letter => letter.toUpperCase());
    }

    function encodePath(path) {
        return path.split("/").map(encodeURIComponent).join("/");
    }

    function getGameImage(gameId, files) {
        const preferred = [
            "icon.png",
            "splash.png",
            "cover.png",
            "thumbnail.png"
        ];

        const gameImages = files.filter(file => {
            const parts = file.path.split("/");

            return parts[0] === gameId &&
                /\.(png|jpe?g|webp|gif|svg)$/i.test(file.path);
        });

        const selected =
            preferred.map(name =>
                gameImages.find(file =>
                    file.path.split("/").pop().toLowerCase() === name
                )
            ).find(Boolean) || gameImages[0];

        if (!selected) return FALLBACK_IMAGE;

        return `${GAMES_CDN}/${encodePath(selected.path)}`;
    }

    function createGameCard(game) {
        const card = gameTemplate.content.firstElementChild.cloneNode(true);

        const image = card.querySelector("img");
        const title = card.querySelector(".game-title");
        const description = card.querySelector(".game-description");

        if (image) {
            image.src = game.image || FALLBACK_IMAGE;
            image.alt = `${game.name} thumbnail`;
            image.loading = "lazy";

            image.onerror = () => {
                image.onerror = null;
                image.src = FALLBACK_IMAGE;
            };
        }

        if (title) {
            title.textContent = game.name;
        }

        if (description) {
            description.textContent = "Click to play";
        }

        card.style.cursor = "pointer";
        card.addEventListener("click", () => openGame(game));

        return card;
    }

    function createGamePlayer() {
        let overlay = document.getElementById("game-player");

        if (overlay) return overlay;

        overlay = document.createElement("div");
        overlay.id = "game-player";

        overlay.innerHTML = `
            <div class="game-player-bar">
                <span id="game-player-title">Game</span>
                <button id="game-player-close">✕</button>
            </div>

            <iframe
                id="game-player-frame"
                title="Game"
                allow="fullscreen; autoplay; gamepad"
                allowfullscreen
            ></iframe>
        `;

        const style = document.createElement("style");

        style.textContent = `
            #game-player {
                position: fixed;
                inset: 0;
                z-index: 99999;
                display: none;
                flex-direction: column;
                background: #000;
            }

            .game-player-bar {
                height: 48px;
                min-height: 48px;
                display: flex;
                align-items: center;
                justify-content: space-between;
                padding: 0 18px;
                background: #080808;
                border-bottom: 1px solid rgba(255,255,255,.18);
                font-family: "Space Mono", monospace;
                color: white;
            }

            #game-player-close {
                width: 32px;
                height: 32px;
                border: 1px solid rgba(255,255,255,.25);
                border-radius: 8px;
                background: transparent;
                color: white;
                cursor: pointer;
            }

            #game-player-close:hover {
                background: rgba(255,255,255,.12);
            }

            #game-player-frame {
                width: 100%;
                height: calc(100% - 48px);
                border: 0;
                background: #000;
            }
        `;

        document.head.appendChild(style);
        document.body.appendChild(overlay);

        overlay.querySelector("#game-player-close")
            .addEventListener("click", closeGame);

        document.addEventListener("keydown", event => {
            if (event.key === "Escape") closeGame();
        });

        return overlay;
    }

    function openGame(game) {
        const overlay = createGamePlayer();

        const frame = overlay.querySelector("#game-player-frame");
        const title = overlay.querySelector("#game-player-title");

        title.textContent = game.name;
        frame.src = game.url;

        overlay.style.display = "flex";
        document.body.style.overflow = "hidden";
    }

    function closeGame() {
        const overlay = document.getElementById("game-player");

        if (!overlay) return;

        overlay.querySelector("#game-player-frame").src = "about:blank";
        overlay.style.display = "none";
        document.body.style.overflow = "";
    }

    async function loadGames() {
        try {
            const response = await fetch(
                `${GAMES_API}/git/trees/${GAMES_BRANCH}?recursive=1`
            );

            if (!response.ok) {
                throw new Error(`GitHub returned ${response.status}`);
            }

            const data = await response.json();

            if (data.truncated) {
                throw new Error("GitHub returned an incomplete repository tree.");
            }

            const ignoredFolders = new Set([
                ".github",
                "img",
                "js"
            ]);

            const folders = data.tree.filter(item =>
                item.type === "tree" &&
                !item.path.includes("/") &&
                !ignoredFolders.has(item.path.toLowerCase())
            );

            const games = folders.map(folder => ({
                id: folder.path,
                name: formatGameName(folder.path),
                url: `${GAMES_CDN}/${encodeURIComponent(folder.path)}/index.html`,
                image: getGameImage(folder.path, data.tree)
            })).sort((a, b) => a.name.localeCompare(b.name));

            status.remove();

            if (games.length === 0) {
                status.textContent = "No games found.";
                gamesGrid.appendChild(status);
                return;
            }

            const fragment = document.createDocumentFragment();

            games.forEach(game => {
                imageCache.set(game.id, game.image);
                fragment.appendChild(createGameCard(game));
            });

            gamesGrid.appendChild(fragment);

        } catch (error) {
            console.error("Failed to load games:", error);

            status.textContent =
                "Couldn't load games. Check your connection and refresh.";
        }
    }

    loadGames();
}