# Evalo

> A synchronized, ephemeral coding environment designed for precision technical interviews.

Evalo is a modern platform for conducting technical interviews with real-time collaborative coding, video communication, and code execution capabilities. Built for interviewers and candidates to collaborate seamlessly in a shared coding environment.

## ✨ Features

### 🎯 Real-Time Collaboration
- **Live Code Editing**: Both people can type at the same time, even in the same line. Nothing is lost when the connection breaks or the page is refreshed
- **Live Cursor Tracking**: See where other participants are typing in real-time with color-coded cursors
- **Synchronized Sessions**: All changes are instantly reflected across all connected participants

### 💻 Code Execution
- **Multi-Language Support**: Execute code in multiple programming languages including:
  - JavaScript
  - Python
  - Java
- **Real-Time Output**: Get instant feedback on code execution
- **Syntax Highlighting**: Powered by Monaco Editor with full IDE-like features

### 📹 Video Communication
- **Integrated Video Calls**: Picture and sound go directly from browser to browser
- **Chat Functionality**: Text chat next to the video call. It is deleted when the host ends the session
- **Screen Sharing**: Show your screen instead of your camera

### 📊 Session Management
- **Dashboard**: Comprehensive dashboard to manage all your interview sessions
- **Active Sessions**: View and join active coding sessions
- **Session History**: Track your recent interview sessions
- **Problem Library**: Curated collection of coding problems for interviews

### 🔐 Authentication & Security
- **Google Sign-In**: People sign in with their Google account, and Evalo stores no passwords
- **User Profiles**: Automatic user profile management
- **Session Privacy**: Each session is isolated and secure

## 🚀 Getting Started

### Prerequisites

- Node.js (v20.19 or higher, or v22.12 or higher)
- npm (not 11.6.2: it writes a `frontend/package-lock.json` that `npm ci` and the Docker build refuse; `npm install -g npm@11` updates it)
- MongoDB database
- Google OAuth client (for signing in, see [Google Sign-In](#google-sign-in))
- Stream.io account (for video calls)
- Your own Piston server (only for running Java, see [Code Execution](#code-execution))

### Installation

1. **Clone the repository**
   ```bash
   git clone https://github.com/ph03iA/Evalo.git
   cd Evalo
   ```

2. **Install dependencies**
   ```bash
   # Install backend dependencies
   cd backend
   npm install

   # Install frontend dependencies
   cd ../frontend
   npm install
   ```

3. **Environment Setup**

   Create a `.env` file in the `backend` directory:
   ```env
   PORT=3000
   DB_URL=your_mongodb_connection_string
   CLIENT_URL=http://localhost:5173
   
   # Google sign-in
   GOOGLE_CLIENT_ID=your_google_client_id
   GOOGLE_CLIENT_SECRET=your_google_client_secret
   # 32 random characters or more, for example from: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   SESSION_SECRET=
   
   # Stream.io Configuration
   STREAM_API_KEY=your_stream_api_key
   STREAM_API_SECRET=your_stream_api_secret
   
   # Running Java
   PISTON_URL=http://localhost:2000/api/v2
   ```

   Create a `.env` file in the `frontend` directory:
   ```env
   VITE_API_URL=http://localhost:3000/api
   ```

4. **Start the development servers**

   **Backend:**
   ```bash
   cd backend
   npm run dev
   ```

   **Frontend:**
   ```bash
   cd frontend
   npm run dev
   ```

5. **Open your browser**
   Navigate to `http://localhost:5173` to access the application.

### Tests

Run `npm test` in `backend` and in `frontend`. The tests need no database, keys or network.

## 📁 Project Structure

```
evalo/
├── backend/
│   ├── src/
│   │   ├── controllers/     # Request handlers
│   │   ├── lib/             # Utilities and configurations
│   │   ├── middleware/      # Express middleware
│   │   ├── models/          # MongoDB models
│   │   ├── routes/          # API routes
│   │   └── server.js        # Express server entry point
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── api/             # API client functions
│   │   ├── components/      # React components
│   │   ├── data/            # Static data (problems, etc.)
│   │   ├── hooks/           # Custom React hooks
│   │   ├── lib/             # Utility functions
│   │   ├── pages/           # Page components
│   │   ├── App.jsx          # Main app component
│   │   └── main.jsx         # Entry point
│   └── package.json
└── package.json
```

## 🛠️ Tech Stack

### Frontend
- **React 19** - UI framework
- **Vite** - Build tool and dev server
- **Monaco Editor** - Code editor (VS Code editor)
- **Tailwind CSS** - Styling
- **React Router** - Routing
- **TanStack Query** - Data fetching and caching
- **Yjs** - Merges what both people type (the backend uses it too)
- **WebRTC** - Video calls from browser to browser

### Backend
- **Node.js** - Runtime environment
- **Express** - Web framework
- **MongoDB** - Database
- **Mongoose** - ODM for MongoDB
- **Google OAuth 2.0** - Sign-in, the login itself is a signed cookie made by the backend
- **ws** - Live connection (WebSocket) between the two people of a session
- **Stream.io** - Video backend

## 🎮 Usage

### Creating a Session

1. Log in to your account
2. Navigate to the Dashboard
3. Click "Create Session"
4. Select a coding problem
5. Click "Copy invite link" and send the link to the candidate

### Joining a Session

1. Click on an active session from the dashboard
2. Or use the session link provided by the host
3. The editor will automatically sync with other participants

### Running Code

1. Write your code in the editor
2. Select the programming language
3. Click the "Run" button
4. View the output in the output panel

## 🔧 Configuration

### Google Sign-In

1. Open the [Google Auth Platform](https://console.cloud.google.com/auth/overview), create a project and click "Get started". Choose **External** as the audience. Do not use "Personal mode": then only you can sign in, and it cannot be changed later.
2. Under **Clients**, create a client of the type **Web application**.
3. Add the **Authorized redirect URIs**. Each address where the app runs needs its own, and it must match exactly:
   - `http://localhost:3000/api/auth/google/callback` for development and Docker
   - `https://your-site/api/auth/google/callback` for the deployed app
4. Copy the client ID and the client secret into the environment variables. Google shows the secret only once.

The app asks Google for the name, email address and picture only. That is why anyone with a Google account can sign in while the app is still in "Testing" at Google.

### Code Execution

JavaScript and Python run in the browser of the person who clicks Run, so they need no server and no setup:

- The program runs in a locked frame that cannot reach the login, the page or the network. After 10 seconds it is stopped.
- JavaScript prints like Node, but Node's own parts (`require`, `process.nextTick`, `setImmediate`) are missing.
- Python is version 3.14 with its standard library ([Pyodide](https://pyodide.org)). The first run loads about 6 MB.

Java runs on [Piston](https://github.com/engineer-man/piston). The browser asks the backend, and the backend asks the Piston server in `PISTON_URL`. The public Piston API has been closed since February 15, 2026, so you need your own. Until `PISTON_URL` is set, the Run button says that running Java is not set up.

On a Linux machine with Docker (cgroup v2):

```bash
docker run --privileged -v $PWD:'/piston' -dit -p 127.0.0.1:2000:2000 --name piston_api ghcr.io/engineer-man/piston

# exactly the version that backend/src/controllers/executeController.js asks for
curl -X POST http://localhost:2000/api/v2/packages -H "Content-Type: application/json" -d '{"language":"java","version":"15.0.2"}'
```

Piston has no login, so the command above opens it to the same machine only. If the backend runs somewhere else, let only the backend reach port 2000, never the whole internet.

### Live Connection

The backend passes the code and the chat from one person to the other over a WebSocket. It needs no setup, but two things matter when you host it:

- Run **one** backend process. A second one would not know the people who are connected to the first.
- Your own proxy in front of the backend must let WebSockets through.

Both stay in the memory of the backend while somebody is in the session. When everybody has left, they wait in MongoDB, and they are deleted when the host ends the session.

### Video Calls

Picture and sound go directly from browser to browser and are encrypted. The backend only passes on the messages that bring the two together. So the two browsers learn each other's network address, and nothing is recorded.

- Camera and microphone only work on `https` pages and on `localhost`.
- To find a way through a home router, each browser asks a public server of Google (`stun.l.google.com`) for its own address.
- Strict company or mobile networks block the direct way. They need a relay, a server that passes the encrypted picture and sound on. Without one the call does not connect there, but the code and the chat still work.

You can run your own relay with [coturn](https://github.com/coturn/coturn). It needs its own server with a public address, because hosts like Render only let web traffic in. [This guide](https://element-hq.github.io/synapse/latest/setup/turn/coturn.html) has a complete `turnserver.conf`, with the rules that keep strangers out of your private network. Then add the relay to the backend's `.env`. From then on Google's server is not used any more:

```env
TURN_URLS=turn:turn.your-domain.com:3478,turn:turn.your-domain.com:3478?transport=tcp
# the same value as static-auth-secret in turnserver.conf
TURN_SECRET=
```

### Database

MongoDB is used for storing sessions and user data. Ensure your MongoDB connection string is correctly set in the backend `.env` file.

## 📝 API Endpoints

### Sign-in
- `GET /api/auth/google` - Go to Google (`returnTo` is the page to come back to)
- `GET /api/auth/google/callback` - Google sends the person back here
- `GET /api/auth/me` - Get the signed-in user
- `POST /api/auth/sign-out` - Sign out

### Sessions
- `GET /api/sessions/active` - Get all active sessions
- `GET /api/sessions/my-recent` - Get user's recent sessions
- `GET /api/sessions/:id` - Get session by ID
- `POST /api/sessions` - Create a new session
- `POST /api/sessions/:id/join` - Join a session
- `POST /api/sessions/:id/end` - End a session
- `WebSocket /api/sessions/:id/live` - Live connection of the two people in a session

### Video
- `GET /api/chat/token` - Get the Stream.io token for the video call

### Code execution
- `POST /api/execute` - Run Java code (`language` and `code`), returns `stdout`, `stderr`, `code` and `signal`

## 🚢 Deployment

### Render Free Keep-Alive

Render free web services spin down after 15 minutes without inbound traffic. Evalo automatically enables a lightweight keep-alive ping on Render web services and requests `/health` every 10 minutes using Render's `RENDER_EXTERNAL_URL`.

Optional environment variables:

```env
KEEP_ALIVE_ENABLED=true
KEEP_ALIVE_URL=https://your-service.onrender.com
KEEP_ALIVE_INTERVAL_MS=600000
```

Set `KEEP_ALIVE_ENABLED=false` to turn it off. Keeping a free service warm consumes free instance hours, so a paid Render instance is still the better option for production traffic.

### Docker

```bash
cp .env.docker.example .env.docker   # then fill it in
docker compose --env-file .env.docker up --build
```

The app runs on `http://localhost:3000`. Do not leave out `--env-file`: the `VITE_` values are built into the page.

### Build for Production

```bash
npm run build
```

This will:
1. Install all dependencies
2. Build the frontend for production
3. Prepare the backend for deployment

### Start Production Server

```bash
npm start
```

Make sure to set `NODE_ENV=production` in your environment variables.

## 🤝 Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/AmazingFeature`)
3. Commit your changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

---

Made with ❤️ for technical interviews

