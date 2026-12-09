import mongoose from "mongoose";

export const connectDB = async (): Promise<void> => {
  try {
    const mongoURI = process.env.MONGO_URI;

    if (!mongoURI) {
      throw new Error("MONGO_URI is missing from .env");
    }

    await mongoose.connect(mongoURI);

    console.log(`MongoDB connected Successfully.`);
  } catch (error) {
    console.error("MongoDB connection failed:", error);
    throw error;
  }
};
