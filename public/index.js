const form = document.getElementById("sj-form");
const address = document.getElementById("sj-address");
const frameWrapper = document.getElementById("sj-frame-wrapper");
const frameElement = document.getElementById("sj-frame");
const frameUrl = document.getElementById("sj-frame-url");
const error = document.getElementById("sj-error");
const errorCode = document.getElementById("sj-error-code");
const topForm = document.getElementById("sj-top-form");

let controller;
let frame;
async function init() {
	controller = await initBootstrap();

	const cachePlugin = new $scramjetUtils.HttpCachePlugin();
	const urlWatcher = new $scramjetUtils.UrlWatcherPlugin((url) => {
	if (document.activeElement !== frameUrl) {
		frameUrl.value = url;
	}
});
	const catchEscapedLinks = new $scramjetUtils.CatchEscapedLinksPlugin(
		(url) => new URL(`/?goto=${encodeURIComponent(url.href)}`, location.origin)
	);

	frame = controller.createFrame(frameElement, {
		plugins: [cachePlugin, urlWatcher, catchEscapedLinks],
	});
}

function showErrorScreen(error, details) {
	frameWrapper.style.display = "none";
	error.textContent = error;
	errorCode.textContent = details;
}

async function navigate(url) {
	if (!frame || !controller) {
		await init();
	}
	if (!url.startsWith("http")) {
		url = `https://${url}`;
	}
	await frame.go(url);
	frameWrapper.style.display = "flex";
}

form.addEventListener("submit", async (e) => {
	e.preventDefault();
	try {
		await navigate(address.value);
	} catch (error) {
		showErrorScreen(error.message, error.stack);
	}
});

topForm.addEventListener("submit", async (e) => {
	e.preventDefault();
	try {
		await navigate(frameUrl.value);
	} catch (err) {
		showErrorScreen(err.message, err.stack);
	}
});


const goto = new URL(location.href).searchParams.get("goto");
if (goto) {
	history.replaceState(null, "", location.pathname);
	address.value = goto;
	navigate(goto).catch((error) => showErrorScreen(error.message, error.stack));
}
document.querySelectorAll(".shortcut-btn").forEach((btn) => {
	btn.addEventListener("click", async () => {
		const targetUrl = btn.dataset.url;
		address.value = targetUrl;
		try {
			await navigate(targetUrl);
		} catch (err) {
			showErrorScreen(err.message, err.stack);
		}
	});
});

document.getElementById("sj-home-btn").addEventListener("click", () => {
	frameWrapper.style.display = "none";
	frameElement.src = "about:blank";
});

document.getElementById("sj-back-btn").addEventListener("click", () => {
	frameElement.contentWindow?.history.back();
});

document.getElementById("sj-reload-btn").addEventListener("click", () => {
	frameElement.contentWindow?.location.reload();
});

const settingsModal = document.getElementById("settings-modal");
const openSettingsBtn = document.getElementById("open-settings-btn");
const closeSettingsBtn = document.getElementById("close-settings-btn");
const toggleParticles = document.getElementById("toggle-particles");
const bgParticles = document.getElementById("bg-particles");

const savedParticles = localStorage.getItem("gravitron-particles");
if (savedParticles === "off") {
	toggleParticles.checked = false;
	bgParticles.style.display = "none";
}

openSettingsBtn.addEventListener("click", () => {
	settingsModal.classList.add("open");
});

closeSettingsBtn.addEventListener("click", () => {
	settingsModal.classList.remove("open");
});

settingsModal.addEventListener("click", (e) => {
	if (e.target === settingsModal) {
		settingsModal.classList.remove("open");
	}
});

toggleParticles.addEventListener("change", () => {
	if (toggleParticles.checked) {
		bgParticles.style.display = "block";
		localStorage.setItem("gravitron-particles", "on");
	} else {
		bgParticles.style.display = "none";
		localStorage.setItem("gravitron-particles", "off");
	}
});
