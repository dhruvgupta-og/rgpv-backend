const express = require('express');
const multer = require('multer');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const jwt = require('jsonwebtoken');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use('/uploads', express.static('uploads'));

// Create uploads directory if it doesn't exist
if (!fs.existsSync('uploads')) {
    fs.mkdirSync('uploads');
}

// Configure multer for file uploads
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, 'uploads/');
    },
    filename: (req, file, cb) => {
        const uniqueName = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, uniqueName + path.extname(file.originalname));
    }
});

const upload = multer({
    storage: storage,
    limits: { fileSize: 10 * 1024 * 1024 }, // 10MB limit
    fileFilter: (req, file, cb) => {
        if (path.extname(file.originalname).toLowerCase() !== '.pdf') {
            return cb(new Error('Only PDF files are allowed'));
        }
        cb(null, true);
    }
});

// In-memory database (Replace with actual database like MongoDB/PostgreSQL)
let contentDatabase = [];
let contentIdCounter = 1;

// Admin authentication middleware
const verifyAdmin = (req, res, next) => {
    const token = req.headers.authorization?.split(' ')[1];
    
    if (!token) {
        return res.status(401).json({
            success: false,
            message: 'No token provided'
        });
    }
    
    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET || 'your-secret-key');
        
        if (decoded.role !== 'admin') {
            return res.status(403).json({
                success: false,
                message: 'Access denied'
            });
        }
        
        req.userId = decoded.id;
        next();
    } catch (error) {
        return res.status(401).json({
            success: false,
            message: 'Invalid token'
        });
    }
};

// Routes

// Admin login
app.post('/api/admin/login', (req, res) => {
    const { email, password } = req.body;
    
    // Simple authentication (Replace with actual database check)
    if (email === process.env.ADMIN_EMAIL && password === process.env.ADMIN_PASSWORD) {
        const token = jwt.sign(
            { id: 1, role: 'admin' },
            process.env.JWT_SECRET || 'your-secret-key',
            { expiresIn: '7d' }
        );
        
        res.json({
            success: true,
            token: token,
            message: 'Login successful'
        });
    } else {
        res.status(401).json({
            success: false,
            message: 'Invalid credentials'
        });
    }
});

// Upload content (Protected)
app.post('/api/upload', verifyAdmin, upload.single('file'), (req, res) => {
    try {
        const {
            branch,
            semester,
            subject,
            subjectCode,
            title,
            description,
            type,
            year,
            examType,
            unit
        } = req.body;
        
        if (!req.file) {
            return res.status(400).json({
                success: false,
                message: 'No file uploaded'
            });
        }
        
        const fileUrl = `${req.protocol}://${req.get('host')}/uploads/${req.file.filename}`;
        
        const content = {
            id: contentIdCounter++,
            branch,
            semester,
            subject,
            subjectCode,
            title,
            description,
            type,
            year,
            examType,
            unit,
            downloadUrl: fileUrl,
            fileName: req.file.filename,
            uploadedAt: new Date().toISOString()
        };
        
        contentDatabase.push(content);
        
        res.json({
            success: true,
            message: 'Content uploaded successfully',
            data: content
        });
    } catch (error) {
        console.error('Upload error:', error);
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

// Get content (Public)
app.get('/api/content', (req, res) => {
    try {
        const { type, branch, semester, subject } = req.query;
        
        let filteredContent = contentDatabase;
        
        if (type) {
            filteredContent = filteredContent.filter(item => item.type === type);
        }
        if (branch) {
            filteredContent = filteredContent.filter(item => item.branch === branch);
        }
        if (semester) {
            filteredContent = filteredContent.filter(item => item.semester === semester);
        }
        if (subject) {
            filteredContent = filteredContent.filter(item => item.subjectCode === subject);
        }
        
        res.json({
            success: true,
            data: filteredContent
        });
    } catch (error) {
        console.error('Fetch error:', error);
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

// Delete content (Protected)
app.delete('/api/content/:id', verifyAdmin, (req, res) => {
    try {
        const contentId = parseInt(req.params.id);
        const contentIndex = contentDatabase.findIndex(item => item.id === contentId);
        
        if (contentIndex === -1) {
            return res.status(404).json({
                success: false,
                message: 'Content not found'
            });
        }
        
        const content = contentDatabase[contentIndex];
        
        // Delete file from storage
        const filePath = path.join('uploads', content.fileName);
        if (fs.existsSync(filePath)) {
            fs.unlinkSync(filePath);
        }
        
        // Remove from database
        contentDatabase.splice(contentIndex, 1);
        
        res.json({
            success: true,
            message: 'Content deleted successfully'
        });
    } catch (error) {
        console.error('Delete error:', error);
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

// Get subjects by branch and semester (Public)
app.get('/api/subjects', (req, res) => {
    const { branch, semester } = req.query;
    
    // Sample subjects data (Replace with actual database)
    const subjects = {
        'CSE-1st': [
            { code: 'BT-101', name: 'Engineering Chemistry', credits: 4 },
            { code: 'BT-102', name: 'Mathematics I', credits: 4 },
            { code: 'BT-103', name: 'Engineering Physics', credits: 4 },
            { code: 'BT-104', name: 'Basic Electrical Engineering', credits: 4 },
            { code: 'BT-105', name: 'English for Communication', credits: 3 }
        ],
        'CSE-3rd': [
            { code: 'CS301', name: 'Data Structures', credits: 4 },
            { code: 'CS302', name: 'Digital Logic Design', credits: 4 },
            { code: 'CS303', name: 'Discrete Mathematics', credits: 4 },
            { code: 'CS304', name: 'Computer Organization', credits: 4 },
            { code: 'CS305', name: 'Object Oriented Programming', credits: 4 },
            { code: 'CS306', name: 'Database Management', credits: 4 }
        ]
    };
    
    const key = `${branch}-${semester}`;
    const result = subjects[key] || subjects['CSE-3rd'];
    
    res.json({
        success: true,
        data: result
    });
});

// Health check
app.get('/api/health', (req, res) => {
    res.json({
        success: true,
        message: 'RGPV API is running',
        timestamp: new Date().toISOString()
    });
});

// Error handling middleware
app.use((err, req, res, next) => {
    console.error(err.stack);
    res.status(500).json({
        success: false,
        message: err.message || 'Internal server error'
    });
});

// Start server
app.listen(PORT, () => {
    console.log(`🚀 RGPV API Server running on http://localhost:${PORT}`);
    console.log(`📁 Uploads directory: ${path.join(__dirname, 'uploads')}`);
    console.log(`🔐 Admin Email: ${process.env.ADMIN_EMAIL || 'admin@rgpv.com'}`);
});

module.exports = app;
