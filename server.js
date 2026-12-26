import dotenv from "dotenv";
dotenv.config();
import http from "node:http";
import express from "express";
import { bootstrap } from "@mercuryworkshop/proxy-bootstrap";

const { routeRequest, routeUpgrade } = await bootstrap();

const app = express();

app.use(express.json());

app.post("/api/chat", async (req, res) => {
	try {
		const apiUrl = "https://openrouter.ai" + "/api/v1/chat/completions";
		const response = await fetch(apiUrl, {
			method: "POST",
			headers: {
				"Content-Type": "application/json",
				"Authorization": `Bearer ${process.env.OPENROUTER_API_KEY}`
			},
			body: JSON.stringify({
				model: "openrouter/free",
				messages: [
					{
						role: "system",
						content: "You are Gravitron AI, a helpful assistant built into the Gravitron web proxy by Gecko Gang. Keep answers clear and concise. Please do not include markdown of any kind in your responses. Always provide direct and straightforward answers without additional formatting."
					},
					{
						role: "user",
						content: req.body.prompt
					}
				]
			})
		});

		const data = await response.json();

		if (!response.ok) {
			console.error("OpenRouter Error:", data);
			return res.status(response.status).json({ error: data.error?.message || "API Error" });
		}

		res.json({ reply: data.choices[0].message.content });
	} catch (error) {
		console.error("Server Error:", error);
		res.status(500).json({ error: error.message });
	}
});

app.use((req, res, next) => {
	if (routeRequest(req, res)) return;
	next();
});
app.use(express.static("public"));

const server = http.createServer(app);

server.on("upgrade", routeUpgrade);

server.listen(3030, () => {
	console.log("Server is running on port 3030");
});
