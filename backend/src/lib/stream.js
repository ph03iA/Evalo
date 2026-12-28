import { StreamChat } from "stream-chat";
import {StreamClient} from "@stream-io/node-sdk"
import { ENV } from "./env.js";

const apiKey = ENV.STREAM_API_KEY;
const apiSecret = ENV.STREAM_API_SECRET;


if(!apiKey || !apiSecret){
    console.error("STREAM_API_KEY OR STREAM_API_SECRET is missing");

}
export const streamClient =  new StreamClient(apiKey, apiSecret); //this is for video calls features
export const chatClient = StreamChat.getInstance(apiKey, apiSecret); //for the names, pictures and tokens of the people in a call
