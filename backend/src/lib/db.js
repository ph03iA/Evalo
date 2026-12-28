import mongoose from "mongoose";
import User from "../models/User.js"
import {ENV} from "./env.js"

export const connectDB = async () => {
    try{
        if(!ENV.DB_URL){
            throw new Error("DB_URL is not defined in the environment variables")
        }
        const conn = await mongoose.connect(ENV.DB_URL)
        console.log("Connected to MongoDB", conn.connection.host)

        // Older databases have unique indexes on clerkId and email. New accounts have no clerkId,
        // so the second one would be refused. This removes the indexes that the User model no longer has.
        await User.init()
        await User.syncIndexes()

    }

    catch (error){
        console.error("MongoDB connection error", error)
        process.exit(1)

    }
};
