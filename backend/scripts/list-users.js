import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import mongoose from 'mongoose';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.join(__dirname, '..', '.env') });

await mongoose.connect(process.env.MONGO_URI);

const User = mongoose.model('User', new mongoose.Schema({}, { strict: false }));
const users = await User.find({}, 'name email role isVerified departmentId isAvailable').lean();
console.log(JSON.stringify(users, null, 2));

await mongoose.disconnect();
process.exit(0);
