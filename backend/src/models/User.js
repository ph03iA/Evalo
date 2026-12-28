import mongoose from "mongoose";
const UserSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true
        },
        email: {
            type: String,
            required: true
        },

        profilePicture: {
            type: String,
            default: ""
        },
        // sparse: accounts from before Google sign-in have none until they sign in again
        googleId: {
            type: String,
            unique: true,
            sparse: true
        }
    },
    { timestamps: true } //createdAt, updatedAt
);
const User = mongoose.model("User", UserSchema)
export default User;