import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './Console.jsx';
import './console.css';
createRoot(document.getElementById('root')).render(<React.StrictMode><App/></React.StrictMode>);
