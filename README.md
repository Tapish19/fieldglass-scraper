# Fieldglass

Fieldglass turns a public webpage into a short English summary. Paste an article URL and click **Summarize**, or click an example to try it. The result includes the original page title, a source link, and the word count of the extracted text.

[Live app](https://fieldglass-scraper.vercel.app) · [Public repository](https://github.com/Tapish19/fieldglass-scraper)

## Run locally

Use Node.js 22.20 or later in the 22.x series and npm. The frontend and backend run together on the same port.

1. Clone the repository and install dependencies.

   ```sh
   git clone https://github.com/Tapish19/fieldglass-scraper.git
   cd fieldglass-scraper
   npm ci
   ```

2. Create an API key in your [Vercel AI Gateway dashboard](https://vercel.com/dashboard/ai-gateway). Copy `.env.example` to **`.env` in the project root**, alongside `package.json`. On macOS or Linux use `cp .env.example .env`. In PowerShell use `Copy-Item .env.example .env`.

   Set the values in that file:

   ```dotenv
   AI_GATEWAY_API_KEY=your_vercel_ai_gateway_key
   PORT=3000
   ```

   The server reads the key at startup. Keep it out of the browser and Git. Restart the server after editing the file.

3. Run `npm start` and open **http://127.0.0.1:3000**. The server serves the HTML, CSS, and JavaScript in `public/` and handles `POST /api/summarize`. One terminal runs both parts. Run `npm test` for the automated checks.

## Request flow

```http
POST /api/summarize
Content-Type: application/json

{"url":"https://info.cern.ch/hypertext/WWW/TheProject.html"}
```

1. The backend validates the URL, resolves its hostname, and connects to a checked public IP. It checks each redirect and reads up to 2 MiB of HTML.
2. The HTML parser removes navigation, scripts, and other peripheral content, then prefers article or main text. For long pages, the backend samples the beginning, middle, and end.
3. The backend reads the [AI Gateway model catalog](https://ai-gateway.vercel.sh/v1/models) and selects a language model with explicit zero input and output prices. It sends the extracted text to the chat completions API and requests a factual paragraph of 2–4 sentences. If free models are unavailable, the API returns a retryable error. The app requires no paid model or OpenAI key.
4. The JSON response contains `summary`, `title`, `url`, `words`, and `model`. Errors return an HTTP error status and a JSON `error` message. The browser shows loading, success, and error states.

The scraper supports public, server-rendered HTML over standard HTTP and HTTPS ports. Pages that require sign-in or client-side rendering may provide too little text. Private network destinations and non-HTML downloads are rejected. Text selected for summarization is sent to the AI provider.

## Deploy on Vercel

Import the GitHub repository into Vercel, select **Other** as the framework, and keep the repository root as the project directory. The checked-in `vercel.json` selects `public/` as the static output and configures the API function. Enable the project's **OIDC token** setting so the function can authenticate to AI Gateway. Alternatively, add `AI_GATEWAY_API_KEY` as a server-side production environment variable. Deploy, open the production URL, and submit a public article.

[AI Gateway authentication](https://vercel.com/docs/ai-gateway/authentication-and-byok) · [Model pricing](https://vercel.com/ai-gateway/models)
