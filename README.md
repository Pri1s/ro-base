# RoBase

RoBase is a browser-based editor for Roblox DataStores that lets developers connect a Roblox experience with an Open Cloud API key, browse DataStores and entries, inspect JSON payloads, and make edits without writing custom admin tooling.

## Local setup

1. Run `npm install`.
2. Run `npm run dev`.
3. Open [http://localhost:3000](http://localhost:3000).
4. Complete the setup flow with a Roblox Open Cloud API key and universe ID.

`/.env.local` is reserved for future local environment variables. The app does not require committed secrets, and API keys should only be entered through the setup screen.

## Deploy to Vercel

1. Push the repository to GitHub.
2. Import the repo into Vercel as a Next.js project.
3. Keep the default build command as `npm run build`.
4. Deploy and complete the setup flow from the production URL with your Roblox API key.

## Get a Roblox Open Cloud API key

1. Open [creator.roblox.com](https://creator.roblox.com/).
2. Go to `Open Cloud` and create a new API key.
3. Grant DataStore list, read, and write permissions for the target experience.
4. Copy the API key and the experience universe ID into the RoBase setup flow.
