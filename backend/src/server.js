import compression from "compression"
import express from "express"
import path from "path"
import { ENV } from "./lib/env.js"
import { startKeepAlive } from "./lib/keepAlive.js"
import { startLive } from "./lib/live.js"
import { connectDB } from "./lib/db.js"
import cors from "cors"
import authRoutes from "./routes/authRoutes.js"
import chatRoutes from "./routes/chatRoutes.js"
import executeRoutes from "./routes/executeRoutes.js"
import sessionRoutes from "./routes/sessionRoutes.js"


const app = express();
const __dirname = path.resolve();

//Render ends https in front of this server, so ask its header whether the visitor uses https
app.set("trust proxy", 1);


//middleware
app.use(compression()); // the editor alone is about 5 MB without it
app.use(express.json());
//credentials:true means?? => server allows browser to include cookies on req
app.use(cors({ origin: ENV.CLIENT_URL, credentials: true }));

app.get("/health", (req, res) => {
    res.status(200).json({
        status: "ok",
        uptime: process.uptime()
    })
});

app.use("/api/auth", authRoutes);
app.use("/api/chat", chatRoutes);
app.use("/api/execute", executeRoutes);
app.use("/api/sessions", sessionRoutes);


//when you pass an array of middleware to express, it automatically falttens and executes them sequentially one by one 
//make ready for deployment
if (ENV.NODE_ENV === "production") {
    app.use(express.static(path.join(__dirname, "../frontend/dist")));

    app.get("/{*any}", (req, res) => {
        res.sendFile(path.join(__dirname, "../frontend", "dist", "index.html"))
    })
}

app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);

    console.error("Unhandled request error", error);

    const statusCode = error.statusCode || error.status || 500;
    const isProduction = ENV.NODE_ENV === "production";

    res.status(statusCode).json({
        message: isProduction ? "Internal Server Error" : error.message || "Internal Server Error"
    });
});


const startServer = async () => {
    try {
        //with a short secret anyone could guess it and sign in as somebody else
        if (!ENV.GOOGLE_CLIENT_ID || !ENV.GOOGLE_CLIENT_SECRET || !(ENV.SESSION_SECRET?.length >= 32)) {
            throw new Error("Sign-in is not set up. GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET and SESSION_SECRET (32 characters or more) are needed, see the README.");
        }
        if (ENV.TURN_URLS && !ENV.TURN_SECRET) throw new Error("TURN_SECRET is missing, see \"Video Calls\" in the README.");
        await connectDB();
        const server = app.listen(ENV.PORT, (error) => {
            if (error) throw error; // express 5 reports a taken port here
            console.log("server is running on port " + ENV.PORT);
            startKeepAlive();
        });
        startLive(server);
    }
    catch (error) {
        console.error("Error strating the server", error);
    }
};

startServer();
