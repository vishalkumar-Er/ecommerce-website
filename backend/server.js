const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const app = express();
app.use(cors());
app.use(express.json());

// 1. MONGODB CONNECTION — MODIFIED (only connection string, no options)
mongoose.connect('mongodb+srv://vishal:vishal123@cluster0.ndywf6l.mongodb.net/ecommerce?appName=Cluster0')
    .then(() => console.log("MongoDB Connected"))
    .catch(err => console.error("MongoDB Connection Error", err));

// 2. SCHEMAS & MODELS
const UserSchema = new mongoose.Schema({
    username: String,
    email: String,
    password: String // Hashed
});
const ProductSchema = new mongoose.Schema({
    name: String,
    description: String,
    price: Number,
    image: String,
    stock: Number
});
const OrderSchema = new mongoose.Schema({
    userId: String,
    items: [{ productId: String, name: String, price: Number, quantity: Number }],
    total: Number,
    date: { type: Date, default: Date.now }
});

const User = mongoose.model('User', UserSchema);
const Product = mongoose.model('Product', ProductSchema);
const Order = mongoose.model('Order', OrderSchema);

// 3. AUTH - Register
app.post('/register', async (req, res) => {
    const { username, email, password } = req.body;
    const userExists = await User.findOne({ email });
    if (userExists) return res.status(400).json({ error: "User already exists" });
    const hashed = await bcrypt.hash(password, 10);
    const user = new User({ username, email, password: hashed });
    await user.save();
    res.json({ message: 'Registration successful' });
});

// 4. AUTH - Login
app.post('/login', async (req, res) => {
    const { email, password } = req.body;
    const user = await User.findOne({ email });
    if (!user) return res.status(400).json({ error: "User not found" });
    const valid = await bcrypt.compare(password, user.password);
    if (!valid) return res.status(401).json({ error: 'Wrong password' });
    const token = jwt.sign({ id: user._id }, 'secret');
    res.json({ token, username: user.username });
});

// 5. GET ALL PRODUCTS
app.get('/products', async (req, res) => {
    const products = await Product.find();
    res.json(products);
});

// 6. GET PRODUCT DETAILS BY ID
app.get('/product/:id', async (req, res) => {
    const product = await Product.findById(req.params.id);
    if (!product) return res.status(404).json({ error: "Product not found" });
    res.json(product);
});

// 7. PLACE ORDER
app.post('/order', async (req, res) => {
    const { token, items } = req.body;
    try {
        const decoded = jwt.verify(token, 'secret');
        let total = 0;
        // Check stock and calculate total
        for (let item of items) {
            const prod = await Product.findById(item.productId);
            if (!prod || prod.stock < item.quantity)
                return res.status(400).json({ error: "Insufficient stock for " + (prod ? prod.name : "unknown product") });
            prod.stock -= item.quantity;
            await prod.save();
            item.price = prod.price;
            item.name = prod.name;
            total += prod.price * item.quantity;
        }
        const order = new Order({ userId: decoded.id, items, total });
        await order.save();
        res.json({ message: 'Order placed!', orderId: order._id });
    } catch (err) {
        res.status(401).json({ error: 'Invalid or expired token' });
    }
});

// 8. GET USER’S ORDERS
app.post('/orders', async (req, res) => {
    const { token } = req.body;
    try {
        const decoded = jwt.verify(token, 'secret');
        const orders = await Order.find({ userId: decoded.id });
        res.json(orders);
    } catch (err) {
        res.status(401).json({ error: 'Invalid or expired token' });
    }
});

// === ADMIN: Get all orders (For Demo Only) ===
app.get('/admin/orders', async (req, res) => {
    // Simple demo: Returns all orders, no auth
    const orders = await Order.find();
    res.json(orders);
});

// 9. SERVER START
app.listen(3000, () => console.log('Server running on port 3000'));
