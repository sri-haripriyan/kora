# Kora Deployment Guide (Vercel Hobby Free + Render Free)

This project is structured into two independent folders (`frontend/` and `backend/`) designed to run strictly within free-tier infrastructure:

- **Frontend**: Static React + Vite + TypeScript SPA on **Vercel Hobby (Free)**
- **Backend**: Single NestJS + Socket.IO service on **Render Web Service (Free)**
- **Ephemeral Storage**: **Render Key Value (Free / Valkey)**
- **Video**: Native peer-to-peer **WebRTC** with public STUN servers (signaled over Socket.IO)

---

## 1. Deploy Storage & Backend on Render (Free)

### A. Create a Render Key Value (Free) Instance
1. Log in to the [Render Dashboard](https://dashboard.render.com).
2. Click **New +** → **Key Value**.
3. Choose a name (e.g., `kora-keyvalue`), select your preferred **Region** (e.g., `Oregon` or `Frankfurt`), and select the **Free** plan.
4. Once provisioned, copy the **Internal Key Value URL** (`redis://red-...:6379`).

> **Important Note on Persistence:** Render Key Value Free is not persistent and can lose stored records on restart. Kora uses it strictly for ephemeral matchmaking queues, temporary presence, active session metadata, short-lived guest sessions, rate limiting, and temporary blocks/reports with TTLs.

### B. Create the Backend Web Service (Free)
1. Click **New +** → **Web Service**.
2. Connect your Git repository.
3. Configure the service in the **same region** as your Key Value instance:
   - **Root Directory:** `backend`
   - **Runtime:** `Node`
   - **Build Command:** `pnpm install --frozen-lockfile && pnpm build`
   - **Start Command:** `pnpm start:prod`
   - **Instance Type:** `Free`
4. Add the following **Environment Variables**:
   - `NODE_ENV`: `production`
   - `REDIS_URL`: *(Paste the Internal Key Value URL from step A)*
   - `FRONTEND_URL`: `https://your-vercel-app.vercel.app` *(Update with your exact Vercel production URL once deployed)*
   - `SESSION_SECRET`: *(Generate a strong 64-character random hex string)*
   - `ADMIN_BOOTSTRAP_KEY`: *(Optional secret key to promote an initial moderator/admin session)*
   - *(Render automatically injects `PORT`; the backend binds to `0.0.0.0:$PORT` and serves both `/api/*` REST and `/socket.io/*` WebSocket connections on the same port.)*
5. Deploy and note your backend URL: `https://your-render-service.onrender.com`.
6. Verify health at `https://your-render-service.onrender.com/api/health`.

---

## 2. Deploy Static Frontend on Vercel (Hobby Free)

1. Log in to [Vercel](https://vercel.com) and click **Add New...** → **Project**.
2. Connect your Git repository.
3. Configure the project:
   - **Framework Preset:** `Vite`
   - **Root Directory:** `frontend`
   - **Build Command:** `pnpm build`
   - **Output Directory:** `dist`
4. Add **Environment Variables**:
   - `VITE_API_URL`: `https://your-render-service.onrender.com`
   - `VITE_SOCKET_URL`: `https://your-render-service.onrender.com`
   - `VITE_STUN_URLS`: `stun:stun.l.google.com:19302,stun:stun1.l.google.com:19302`
5. Click **Deploy**.
6. Once deployed, copy your exact Vercel production URL (e.g., `https://kora-chat.vercel.app`) and set it as `FRONTEND_URL` in your Render Web Service environment variables so CORS and cross-origin cookies work properly.

---

## 3. WebRTC & Network Considerations

- Video calls use native WebRTC peer-to-peer connections with public STUN servers and **no paid TURN relay**.
- Direct peer-to-peer WebRTC can expose participants' public IP addresses to each other and may fail to connect behind symmetric NATs or restrictive corporate/mobile firewalls.
