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
        const apiUrl = "https://ai.hackclub.com/proxy/v1/chat/completions";

        const messages = [
            {
                role: "system",
                content: "You are Gravitron AI, a helpful assistant built into the Gravitron web proxy by Gecko Gang. Keep answers clear and concise. Please do not include markdown of any kind in your responses. Always provide direct and straightforward answers without additional formatting."
            },
            {
                role: "user",
                content: req.body.prompt
            }
        ];

        async function askModel(model) {
            const response = await fetch(apiUrl, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${process.env.OPENROUTER_API_KEY}`
                },
                body: JSON.stringify({
                    model,
                    messages
                })
            });

            const data = await response.json();

            if (!response.ok) {
                const error = new Error(
                    data.error?.message || "API Error"
                );

                error.status = response.status;
                throw error;
            }

            return data.choices[0].message.content;
        }

        let reply;
        let usedModel;

        try {
            reply = await askModel("openai/gpt-4o-mini");
            usedModel = "openai/gpt-4o-mini";
        } catch (error) {
            if (![402, 403, 429].includes(error.status) && error.status < 500) {
                throw error;
            }

            console.log("Paid model unavailable. Switching to free model.");

            reply = await askModel("openrouter/free");
            usedModel = "openrouter/free";
        }

        res.json({ reply, model: usedModel });

    } catch (error) {
        console.error("Server Error:", error);

        res.status(500).json({
            error: error.message || "API Error"
        });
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
