require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const helmet = require('helmet');

const ProductRouter = require('./routes/ProductRouter');
const CategoryRouter = require('./routes/CategoryRouter');
const NetworkRouter = require('./routes/NetworkRouter');
const NetworkProductRouter = require('./routes/NetworkProductRouter');
const UserRouter = require('./routes/UserRouter');

const PORT = process.env.PORT || 3000;

const app = express();

app.use(helmet());
app.use(cors()); 
app.use(express.json()); 

mongoose.set('returnDocument', 'after');

mongoose.connect(process.env.MONGO_URI)
  .then(() => console.log('Successfully connected to Database'))
  .catch(err => console.error('Error connecting to Database', err));

app.use('/api/products', ProductRouter);
app.use('/api/categories', CategoryRouter);
app.use('/api/networks', NetworkRouter);
app.use('/api/network-products', NetworkProductRouter);
app.use('/api/users', UserRouter);

app.use((err, req, res, next) => {
    const statusCode = res.statusCode === 200 ? 500 : res.statusCode;
    res.status(statusCode);
    res.json({
        message: err.message,
        stack: process.env.NODE_ENV === 'production' ? null : err.stack,
    });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Server is running on port ${PORT}`);
});