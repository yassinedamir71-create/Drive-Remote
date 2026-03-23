import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import { fileURLToPath } from "url";
import { google } from "googleapis";
import axios from "axios";
import dotenv from "dotenv";
import cors from "cors";
import multer from "multer";
import fs from "fs";

dotenv.config();

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = path.join(process.cwd(), "downloads");
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    cb(null, uniqueSuffix + "-" + file.originalname);
  },
});
const upload = multer({ storage: storage });

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;

app.set("trust proxy", true); // Required for AI Studio environment
app.use(express.json());
app.use(cors());

const getRedirectUri = (req: any) => {
  let uri = process.env.GOOGLE_REDIRECT_URI;
  
  if (!uri) {
    const host = req.get('host');
    uri = `https://${host}/auth/callback`;
  }

  // Ensure it ends with /auth/callback
  if (!uri.endsWith('/auth/callback')) {
    uri = uri.replace(/\/$/, "") + '/auth/callback';
  }
  
  return uri;
};

// API Routes
app.get("/api/auth/url", (req, res) => {
  const scopes = [
    "https://www.googleapis.com/auth/drive.file",
    "https://www.googleapis.com/auth/userinfo.email",
    "https://www.googleapis.com/auth/userinfo.profile",
  ];

  const redirectUri = getRedirectUri(req);
  
  // Create a fresh client for each request to ensure correct redirect URI
  const client = new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    redirectUri
  );

  const url = client.generateAuthUrl({
    access_type: "offline",
    scope: scopes,
    prompt: "consent",
  });

  res.json({ url });
});

app.get("/auth/callback", async (req, res) => {
  const { code } = req.query;
  const redirectUri = getRedirectUri(req);

  try {
    const client = new google.auth.OAuth2(
      process.env.GOOGLE_CLIENT_ID,
      process.env.GOOGLE_CLIENT_SECRET,
      redirectUri
    );
    const { tokens } = await client.getToken(code as string);
    
    // Return a script that sends the tokens back to the opener and closes the popup
    res.send(`
      <html>
        <body>
          <script>
            if (window.opener) {
              window.opener.postMessage({ 
                type: 'OAUTH_AUTH_SUCCESS', 
                tokens: ${JSON.stringify(tokens)} 
              }, '*');
              window.close();
            } else {
              window.location.href = '/';
            }
          </script>
          <p>Authentication successful. You can close this window.</p>
        </body>
      </html>
    `);
  } catch (error) {
    console.error("Error exchanging code for tokens:", error);
    res.status(500).send("Authentication failed");
  }
});

// File Upload Route
app.post("/api/upload", upload.single("file"), (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "No file uploaded" });
    }
    
    const fileUrl = `${req.protocol}://${req.get("host")}/api/download/${req.file.filename}`;
    res.json({ 
      success: true, 
      fileName: req.file.originalname,
      downloadUrl: fileUrl 
    });
  } catch (error) {
    console.error("Upload error:", error);
    res.status(500).json({ error: "Failed to upload file" });
  }
});

// Direct Download Route
app.get("/api/download/:filename", (req, res) => {
  const filename = req.params.filename;
  const filePath = path.join(process.cwd(), "downloads", filename);

  if (fs.existsSync(filePath)) {
    res.download(filePath, (err) => {
      if (err) {
        console.error("Download error:", err);
        res.status(500).send("Error downloading file");
      }
    });
  } else {
    res.status(404).send("File not found");
  }
});

// Process URL Route (Modified to provide direct download)
app.post("/api/process-direct", async (req, res) => {
  const { url, filename } = req.body;
  if (!url) return res.status(400).json({ error: "URL is required" });

  try {
    const fileName = filename || `download-${Date.now()}.pdf`;
    const filePath = path.join(process.cwd(), "downloads", fileName);
    
    if (!fs.existsSync(path.join(process.cwd(), "downloads"))) {
      fs.mkdirSync(path.join(process.cwd(), "downloads"), { recursive: true });
    }

    const response = await axios({
      method: "get",
      url: url,
      responseType: "stream",
    });

    const writer = fs.createWriteStream(filePath);
    response.data.pipe(writer);

    await new Promise((resolve, reject) => {
      writer.on("finish", () => resolve(null));
      writer.on("error", reject);
    });

    const downloadUrl = `${req.protocol}://${req.get("host")}/api/download/${fileName}`;
    res.json({ 
      success: true, 
      fileName: fileName,
      downloadUrl: downloadUrl 
    });
  } catch (error) {
    console.error("Process error:", error);
    res.status(500).json({ error: "Failed to process URL" });
  }
});

app.post("/api/drive/upload-file", upload.single("file"), async (req, res) => {
  const { folderId, tokens: tokensStr, filename } = req.body;

  if (!req.file || !tokensStr) {
    return res.status(400).json({ error: "Missing file or tokens" });
  }

  let tokens;
  try {
    tokens = JSON.parse(tokensStr);
  } catch (e) {
    return res.status(400).json({ error: "Invalid tokens format" });
  }

  const filePath = req.file.path;

  try {
    // Fix Arabic/UTF-8 filename encoding from multer
    const decodedOriginalName = Buffer.from(req.file.originalname, 'latin1').toString('utf8');
    const finalFilename = filename || decodedOriginalName;

    const redirectUri = getRedirectUri(req);
    const client = new google.auth.OAuth2(
      process.env.GOOGLE_CLIENT_ID,
      process.env.GOOGLE_CLIENT_SECRET,
      redirectUri
    );
    client.setCredentials(tokens);
    const drive = google.drive({ version: "v3", auth: client });

    // Upload to Google Drive
    const driveResponse = await drive.files.create({
      requestBody: {
        name: finalFilename,
        parents: folderId ? [folderId] : undefined,
      },
      media: {
        mimeType: req.file.mimetype,
        body: fs.createReadStream(filePath),
      },
      fields: "id, name, webViewLink, webContentLink",
    });

    // Set permissions to anyone with link
    await drive.permissions.create({
      fileId: driveResponse.data.id!,
      requestBody: {
        role: "reader",
        type: "anyone",
      },
    });

    // Delete the local file after upload
    fs.unlinkSync(filePath);

    res.json({
      success: true,
      file: driveResponse.data,
      downloadLink: `https://drive.google.com/uc?export=download&id=${driveResponse.data.id}`,
    });
  } catch (error: any) {
    console.error("Drive upload error:", error.message);
    // Cleanup local file on error
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    res.status(500).json({ error: error.message });
  }
});

app.post("/api/drive/upload-url", async (req, res) => {
  const { url, folderId, tokens, filename, cookies } = req.body;

  if (!url || !tokens) {
    return res.status(400).json({ error: "Missing required fields" });
  }

  try {
    const redirectUri = getRedirectUri(req);
    const client = new google.auth.OAuth2(
      process.env.GOOGLE_CLIENT_ID,
      process.env.GOOGLE_CLIENT_SECRET,
      redirectUri
    );
    client.setCredentials(tokens);
    const drive = google.drive({ version: "v3", auth: client });

    // 1. Fetch the file from the URL
    // We use a stream to handle large files and pipe directly to Drive
    const response = await axios({
      method: "get",
      url: url,
      responseType: "stream",
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.37 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.37",
        "Cookie": cookies || "", // Allow user to pass their Scribd session cookies
      }
    });

    const contentType = response.headers["content-type"] || "application/octet-stream";
    
    // Try to get filename from content-disposition or URL
    let finalFilename = filename;
    if (!finalFilename) {
      const contentDisposition = response.headers["content-disposition"];
      if (contentDisposition && contentDisposition.includes("filename=")) {
        const match = contentDisposition.match(/filename="?([^";]+)"?/);
        if (match) finalFilename = match[1];
      }
      if (!finalFilename) {
        finalFilename = url.split('/').pop()?.split('?')[0] || "downloaded_file";
      }
    }

    // 2. Upload to Google Drive
    const driveResponse = await drive.files.create({
      requestBody: {
        name: finalFilename,
        parents: folderId ? [folderId] : undefined,
      },
      media: {
        mimeType: contentType,
        body: response.data,
      },
      fields: "id, name, webViewLink, webContentLink",
    });

    // 3. Set permissions to anyone with link (optional, but requested by user "download link pops up")
    await drive.permissions.create({
      fileId: driveResponse.data.id!,
      requestBody: {
        role: "reader",
        type: "anyone",
      },
    });

    res.json({
      success: true,
      file: driveResponse.data,
      downloadLink: `https://drive.google.com/uc?export=download&id=${driveResponse.data.id}`,
    });
  } catch (error: any) {
    console.error("Upload error:", error.message);
    res.status(500).json({ error: error.message });
  }
});

// Vite middleware for development
if (process.env.NODE_ENV !== "production") {
  const vite = await createViteServer({
    server: { middlewareMode: true },
    appType: "spa",
  });
  app.use(vite.middlewares);
} else {
  const distPath = path.join(process.cwd(), "dist");
  app.use(express.static(distPath));
  app.get("*", (req, res) => {
    res.sendFile(path.join(distPath, "index.html"));
  });
}

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
