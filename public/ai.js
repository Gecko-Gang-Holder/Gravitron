if (localStorage.getItem("gravitron-particles") === "off") {
	const bg = document.querySelector(".bg-animation");
	if (bg) bg.style.display = "none";
}
document.addEventListener("DOMContentLoaded", () => {
	const chatForm = document.getElementById("chat-form");
	const chatBox = document.getElementById("chat-box");
	const input = document.getElementById("ai-input");
	const sendBtn = document.getElementById("send-btn");

	function addBubble(text, sender, isThinking = false) {
		const div = document.createElement("div");
		div.className = `msg ${sender}` + (isThinking ? " thinking" : "");
		div.textContent = text;
		chatBox.appendChild(div);
		chatBox.scrollTop = chatBox.scrollHeight;
		return div;
	}

	chatForm.addEventListener("submit", async (e) => {
		e.preventDefault();

		const prompt = input.value.trim();
		if (!prompt) return;

		addBubble(prompt, "user");
		input.value = "";
		input.disabled = true;
		sendBtn.disabled = true;

		const thinkingBubble = addBubble("Thinking...", "ai", true);

		try {
			const res = await fetch("/api/chat", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ prompt })
			});

			const data = await res.json();
			thinkingBubble.remove();

			if (data.reply) {
				addBubble(data.reply, "ai");
			} else {
				addBubble("Error: " + (data.error || "Could not get a reply."), "ai");
			}
		} catch (err) {
			thinkingBubble.remove();
			addBubble("Network error reaching server.", "ai");
		} finally {
			input.disabled = false;
			sendBtn.disabled = false;
			input.focus();
		}
	});
});