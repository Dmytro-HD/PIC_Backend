require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const Product = require('./models/Product');
const Network = require('./models/Network');
const NetworkProduct = require('./models/NetworkProduct');

const app = express();

app.use(cors()); 
app.use(express.json()); 

mongoose.connect(process.env.MONGO_URI)
  .then(() => console.log('✅ Успішно підключено до MongoDB'))
  .catch(err => console.error('❌ Помилка підключення до MongoDB:', err));

app.get('/api/products', async (req, res) => {
  try {
    const products = await Product.find().sort({ createdAt: -1 }); 
    res.json(products);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

app.post('/api/products', async (req, res) => {
  try {
    const newProduct = new Product(req.body);
    const savedProduct = await newProduct.save();
    res.status(201).json(savedProduct);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

app.put('/api/products/:id', async (req, res) => {
  try {
    const updatedProduct = await Product.findByIdAndUpdate(
      req.params.id, 
      req.body, 
      { new: true } 
    );
    res.json(updatedProduct);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

app.delete('/api/products/:id', async (req, res) => {
  try {
    await Product.findByIdAndDelete(req.params.id);
    res.json({ message: 'Товар успішно видалено' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});



app.get('/api/networks', async (req, res) => {
  try {
    const networks = await Network.find().sort({ createdAt: -1 });
    res.json(networks);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

app.post('/api/networks', async (req, res) => {
  try {
    const newNetwork = new Network({
      name: req.body.name,
      address: req.body.address,
      image: req.body.image
    });
    const savedNetwork = await newNetwork.save();
    res.status(201).json(savedNetwork);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

app.put('/api/networks/:id', async (req, res) => {
  try {
    const updatedNetwork = await Network.findByIdAndUpdate(req.params.id, req.body, { new: true });
    res.json(updatedNetwork);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

app.delete('/api/networks/:id', async (req, res) => {
  try {
    await Network.findByIdAndDelete(req.params.id);
    res.json({ message: 'Мережу успішно видалено' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});



app.get('/api/network-products-all', async (req, res) => {
  try {
    const allLinks = await NetworkProduct.find();
    res.json(allLinks);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

app.post('/api/network-products', async (req, res) => {
  try {
    const { networkId, productId } = req.body;

    const existingEntry = await NetworkProduct.findOne({ networkId, productId });
    if (existingEntry) {
      return res.status(400).json({ message: 'Цей товар вже додано до цієї точки' });
    }

    const newLink = new NetworkProduct({ networkId, productId });
    const savedLink = await newLink.save();
    res.status(201).json(savedLink);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

app.get('/api/networks/:networkId/products', async (req, res) => {
  try {
    const networkProducts = await NetworkProduct.find({ networkId: req.params.networkId })
      .populate('productId'); 
      
    // Форматуємо відповідь
    const formattedData = networkProducts.map(np => {
      if (!np.productId) return null; 
      
      return {
        linkId: np._id, 
        ...np.productId._doc 
      };
    }).filter(item => item !== null); 
    res.json(formattedData);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

app.delete('/api/network-products/:linkId', async (req, res) => {
  try {
    await NetworkProduct.findByIdAndDelete(req.params.linkId);
    res.json({ message: 'Товар успішно відкріплено від точки' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});


const PORT = process.env.PORT || 3000;

app.listen(PORT, '0.0.0.0', () => {
  console.log(`🚀 Сервер запущено на порту ${PORT}`);
});