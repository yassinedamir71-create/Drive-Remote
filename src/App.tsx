import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import { 
  Cloud, 
  Link as LinkIcon, 
  FileText, 
  CheckCircle2, 
  AlertCircle, 
  Loader2, 
  ExternalLink, 
  Copy, 
  FolderOpen,
  Settings2,
  Lock,
  Upload,
  FileUp,
  Download,
  X
} from "lucide-react";

interface DriveFile {
  id: string;
  name: string;
  webViewLink: string;
  webContentLink: string;
}

interface UploadResult {
  success: boolean;
  file: DriveFile;
  downloadLink: string;
}

export default function App() {
  const [tokens, setTokens] = useState<any>(() => {
    const saved = localStorage.getItem("google_tokens");
    return saved ? JSON.parse(saved) : null;
  });
  const [url, setUrl] = useState("");
  const [cookies, setCookies] = useState("");
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [directDownloadUrl, setDirectDownloadUrl] = useState<string | null>(null);
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [driveFile, setDriveFile] = useState<File | null>(null);

  const handleFileDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file) setUploadedFile(file);
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) setUploadedFile(file);
  };

  const handleDirectUpload = async () => {
    if (!uploadedFile) return;
    
    setIsUploading(true);
    setDirectDownloadUrl(null);
    
    const formData = new FormData();
    formData.append("file", uploadedFile);

    try {
      const response = await fetch("/api/upload", {
        method: "POST",
        body: formData,
      });
      const data = await response.json();
      if (data.success) {
        setDirectDownloadUrl(data.downloadUrl);
        setUploadedFile(null);
      } else {
        alert(data.error || "Upload failed");
      }
    } catch (error) {
      console.error("Upload error:", error);
      alert("Failed to upload file");
    } finally {
      setIsUploading(false);
    }
  };

  const handleDirectUrlDownload = async () => {
    if (!url) return;
    
    setIsUploading(true);
    setDirectDownloadUrl(null);

    try {
      const response = await fetch("/api/process-direct", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url, filename: "downloaded_file.pdf" }),
      });
      const data = await response.json();
      if (data.success) {
        setDirectDownloadUrl(data.downloadUrl);
      } else {
        alert(data.error || "Failed to process URL");
      }
    } catch (error) {
      console.error("Process error:", error);
      alert("Failed to process URL");
    } finally {
      setIsUploading(false);
    }
  };
  const [filename, setFilename] = useState("");
  const [folderId, setFolderId] = useState<string>(() => {
    return localStorage.getItem("drive_folder_id") || "";
  });
  const [uploadType, setUploadType] = useState<"file" | "url">("file");
  const [result, setResult] = useState<UploadResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    localStorage.setItem("drive_folder_id", folderId);
  }, [folderId]);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.data?.type === "OAUTH_AUTH_SUCCESS") {
        const newTokens = event.data.tokens;
        setTokens(newTokens);
        localStorage.setItem("google_tokens", JSON.stringify(newTokens));
      }
    };
    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, []);

  const handleConnect = async () => {
    try {
      const response = await fetch("/api/auth/url");
      const { url } = await response.json();
      window.open(url, "google_auth", "width=600,height=700");
    } catch (err) {
      setError("Failed to get auth URL");
    }
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tokens) return;
    if (uploadType === "file" && !driveFile) return;
    if (uploadType === "url" && !url) return;

    setIsUploading(true);
    setError(null);
    setResult(null);

    try {
      let response;
      if (uploadType === "file") {
        const formData = new FormData();
        formData.append("file", driveFile!);
        formData.append("folderId", folderId);
        formData.append("tokens", JSON.stringify(tokens));
        
        response = await fetch("/api/drive/upload-file", {
          method: "POST",
          body: formData,
        });
      } else {
        response = await fetch("/api/drive/upload-url", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            url,
            folderId,
            tokens,
            filename: filename || "remote_upload",
            cookies
          }),
        });
      }

      const data = await response.json();
      if (data.success) {
        setResult(data);
        setDriveFile(null);
        setUrl("");
      } else {
        setError(data.error || "Upload failed");
      }
    } catch (err) {
      setError("An error occurred during upload");
    } finally {
      setIsUploading(false);
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleLogout = () => {
    setTokens(null);
    localStorage.removeItem("google_tokens");
  };

  const [showSetup, setShowSetup] = useState(false);

  const redirectUri = `${window.location.origin}/auth/callback`;

  return (
    <div className="min-h-screen bg-[#f5f5f5] text-[#1a1a1a] font-sans selection:bg-[#7c6af7]/20">
      {/* Header */}
      <header className="bg-white border-b border-gray-200 sticky top-0 z-10">
        <div className="max-w-5xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-[#7c6af7] rounded-lg flex items-center justify-center text-white">
              <Cloud size={20} />
            </div>
            <h1 className="font-semibold text-lg tracking-tight">Drive Porter</h1>
          </div>
          
          <div className="flex items-center gap-3">
            {!tokens && (
              <button 
                onClick={() => setShowSetup(!showSetup)}
                className="text-xs font-bold uppercase tracking-widest text-gray-400 hover:text-[#7c6af7] transition-colors flex items-center gap-1"
              >
                <Settings2 size={14} />
                Setup Guide
              </button>
            )}
            {tokens ? (
              <div className="flex items-center gap-4">
                <span className="text-sm text-gray-500 hidden sm:inline">Connected</span>
                <button 
                  onClick={handleLogout}
                  className="text-xs font-medium text-red-500 hover:text-red-600 transition-colors"
                >
                  Disconnect
                </button>
              </div>
            ) : (
              <button 
                onClick={handleConnect}
                className="bg-[#7c6af7] text-white px-4 py-2 rounded-full text-sm font-medium hover:bg-[#6b59e6] transition-all shadow-sm active:scale-95"
              >
                Connect Drive
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-6 py-4">
        <AnimatePresence>
          {showSetup && !tokens && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="mb-8 overflow-hidden"
            >
              <div className="bg-blue-50 border border-blue-100 rounded-3xl p-6 space-y-4">
                <h3 className="font-bold text-blue-900 flex items-center gap-2">
                  <AlertCircle size={18} />
                  Fixing "redirect_uri_mismatch" Error
                </h3>
                <p className="text-sm text-blue-800 leading-relaxed">
                  Google requires the exact URL below to be registered in your Cloud Console. Copy it and add it to your <strong>Authorized redirect URIs</strong>:
                </p>
                <div className="bg-white p-3 rounded-xl border border-blue-200 space-y-2">
                  <div className="flex items-center justify-between gap-3">
                    <code className="text-[10px] font-mono text-blue-600 break-all">{redirectUri}</code>
                    <button 
                      onClick={() => copyToClipboard(redirectUri)}
                      className="shrink-0 p-2 hover:bg-blue-50 rounded-lg transition-colors text-blue-600"
                    >
                      <Copy size={16} />
                    </button>
                  </div>
                  {/* Show the other potential URI if it exists */}
                  {window.location.origin.includes('ais-dev') && (
                    <div className="flex items-center justify-between gap-3 border-t border-blue-50 pt-2">
                      <code className="text-[10px] font-mono text-blue-400 break-all">
                        {redirectUri.replace('ais-dev', 'ais-pre')}
                      </code>
                      <button 
                        onClick={() => copyToClipboard(redirectUri.replace('ais-dev', 'ais-pre'))}
                        className="shrink-0 p-2 hover:bg-blue-50 rounded-lg transition-colors text-blue-400"
                      >
                        <Copy size={16} />
                      </button>
                    </div>
                  )}
                  {window.location.origin.includes('ais-pre') && (
                    <div className="flex items-center justify-between gap-3 border-t border-blue-50 pt-2">
                      <code className="text-[10px] font-mono text-blue-400 break-all">
                        {redirectUri.replace('ais-pre', 'ais-dev')}
                      </code>
                      <button 
                        onClick={() => copyToClipboard(redirectUri.replace('ais-pre', 'ais-dev'))}
                        className="shrink-0 p-2 hover:bg-blue-50 rounded-lg transition-colors text-blue-400"
                      >
                        <Copy size={16} />
                      </button>
                    </div>
                  )}
                </div>
                <div className="text-xs text-blue-700">
                  <ol className="list-decimal list-inside space-y-1">
                    <li>Go to <a href="https://console.cloud.google.com/apis/credentials" target="_blank" className="underline font-bold">Google Cloud Console</a></li>
                    <li>Edit your <strong>OAuth 2.0 Client ID</strong></li>
                    <li>Paste the URI above into <strong>Authorized redirect URIs</strong></li>
                    <li>Click <strong>Save</strong> and wait 60 seconds</li>
                  </ol>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="space-y-8">
          {/* Google Drive Section */}
          {!tokens ? (
            <motion.div 
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-white rounded-3xl p-12 text-center shadow-sm border border-gray-100"
            >
              <div className="w-20 h-20 bg-[#7c6af7]/10 rounded-full flex items-center justify-center mx-auto mb-6 text-[#7c6af7]">
                <Lock size={40} />
              </div>
              <h2 className="text-2xl font-bold mb-4">Connect Google Drive</h2>
              <p className="text-gray-500 mb-8 max-w-md mx-auto">
                Connect your Google Drive to start remote uploading files directly to your cloud storage.
              </p>
              <button 
                onClick={handleConnect}
                className="bg-[#7c6af7] text-white px-8 py-4 rounded-2xl font-bold text-lg hover:bg-[#6b59e6] transition-all shadow-lg shadow-[#7c6af7]/20 active:scale-95 flex items-center gap-3 mx-auto"
              >
                <Cloud size={24} />
                Connect Drive
              </button>
            </motion.div>
          ) : (
            <motion.div 
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-white rounded-3xl p-8 shadow-sm border border-gray-100"
            >
              <div className="flex items-center justify-between mb-8">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-[#7c6af7]/10 rounded-xl text-[#7c6af7]">
                    <Cloud size={20} />
                  </div>
                  <h2 className="text-xl font-bold text-gray-900">Remote Upload to Drive</h2>
                </div>
                
                <div className="flex bg-gray-100 p-1 rounded-xl">
                  <button 
                    onClick={() => setUploadType("file")}
                    className={`px-4 py-2 rounded-lg text-xs font-bold transition-all ${uploadType === 'file' ? 'bg-white shadow-sm text-[#7c6af7]' : 'text-gray-500 hover:text-gray-700'}`}
                  >
                    Local File
                  </button>
                  <button 
                    onClick={() => setUploadType("url")}
                    className={`px-4 py-2 rounded-lg text-xs font-bold transition-all ${uploadType === 'url' ? 'bg-white shadow-sm text-[#7c6af7]' : 'text-gray-500 hover:text-gray-700'}`}
                  >
                    Remote URL
                  </button>
                </div>
              </div>

              <form onSubmit={handleUpload} className="space-y-4">
                <div className="grid md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className="block text-xs font-bold uppercase tracking-wider text-gray-400 flex items-center gap-2">
                      <FolderOpen size={14} />
                      Target Folder ID (Saved)
                    </label>
                    <input 
                      type="text" 
                      placeholder="Paste Folder ID here..."
                      value={folderId}
                      onChange={(e) => setFolderId(e.target.value)}
                      className="w-full bg-gray-50 border-0 rounded-2xl px-5 py-3 focus:ring-2 focus:ring-[#7c6af7] transition-all outline-none text-sm"
                    />
                  </div>

                  {uploadType === "url" && (
                    <div className="space-y-2">
                      <label className="block text-xs font-bold uppercase tracking-wider text-gray-400 flex items-center gap-2">
                        <FileText size={14} />
                        Filename (Optional)
                      </label>
                      <input 
                        type="text" 
                        placeholder="e.g. document.pdf"
                        value={filename}
                        onChange={(e) => setFilename(e.target.value)}
                        className="w-full bg-gray-50 border-0 rounded-2xl px-5 py-3 focus:ring-2 focus:ring-[#7c6af7] transition-all outline-none text-sm"
                      />
                    </div>
                  )}
                </div>

                {uploadType === "url" ? (
                  <div className="space-y-2">
                    <label className="block text-xs font-bold uppercase tracking-wider text-gray-400 flex items-center gap-2">
                      <LinkIcon size={14} />
                      Direct Download URL
                    </label>
                    <input 
                      type="url" 
                      required
                      placeholder="https://example.com/file.pdf"
                      value={url}
                      onChange={(e) => setUrl(e.target.value)}
                      className="w-full bg-gray-50 border-0 rounded-2xl px-5 py-3 focus:ring-2 focus:ring-[#7c6af7] transition-all outline-none text-sm"
                    />
                  </div>
                ) : (
                  <div className="space-y-2">
                    <label className="block text-xs font-bold uppercase tracking-wider text-gray-400 flex items-center gap-2">
                      <Upload size={14} />
                      Select Local File
                    </label>
                    <div 
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => {
                        e.preventDefault();
                        const file = e.dataTransfer.files[0];
                        if (file) setDriveFile(file);
                      }}
                      className={`border-2 border-dashed rounded-2xl p-4 transition-all flex flex-col items-center justify-center gap-2 cursor-pointer ${
                        driveFile ? 'border-[#7c6af7] bg-[#7c6af7]/5' : 'border-gray-100 hover:border-[#7c6af7]/30 hover:bg-gray-50'
                      }`}
                      onClick={() => document.getElementById('driveFileInput')?.click()}
                    >
                      <input 
                        type="file" 
                        id="driveFileInput" 
                        className="hidden" 
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) setDriveFile(file);
                        }}
                      />
                      {driveFile ? (
                        <>
                          <CheckCircle2 className="text-[#7c6af7]" size={24} />
                          <span className="text-xs font-bold text-gray-700 truncate max-w-full px-4">{driveFile.name}</span>
                          <button 
                            onClick={(e) => { e.stopPropagation(); setDriveFile(null); }}
                            className="text-[10px] text-red-500 font-bold hover:underline"
                          >
                            Change File
                          </button>
                        </>
                      ) : (
                        <>
                          <FileUp className="text-gray-300" size={24} />
                          <div className="text-center">
                            <p className="text-xs font-bold text-gray-700">Drag & drop or click to select</p>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                )}

                <button 
                  type="submit"
                  disabled={isUploading || (uploadType === 'file' ? !driveFile : !url)}
                  className="w-full bg-[#7c6af7] text-white py-4 rounded-2xl font-bold text-base hover:bg-[#6b59e6] transition-all shadow-lg shadow-[#7c6af7]/20 active:scale-[0.98] disabled:opacity-50 disabled:active:scale-100 flex items-center justify-center gap-3"
                >
                  {isUploading ? (
                    <>
                      <Loader2 className="animate-spin" />
                      {uploadType === 'url' ? 'Fetching & Uploading...' : 'Uploading to Drive...'}
                    </>
                  ) : (
                    <>
                      {uploadType === 'url' ? <LinkIcon size={20} /> : <Cloud size={20} />}
                      {uploadType === 'url' ? 'Start Remote Upload' : 'Upload to Drive'}
                    </>
                  )}
                </button>
              </form>

              {/* Error Message */}
              <AnimatePresence>
                {error && (
                  <motion.div 
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    className="bg-red-50 border border-red-100 text-red-600 p-4 rounded-2xl flex items-start gap-3 mt-6"
                  >
                    <AlertCircle className="shrink-0 mt-0.5" size={18} />
                    <p className="text-sm font-medium">{error}</p>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Result Section */}
              <AnimatePresence>
                {result && (
                  <motion.div 
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="bg-white rounded-3xl p-8 shadow-sm border border-[#4ade80]/30 mt-8"
                  >
                    <div className="flex items-center gap-3 mb-6">
                      <div className="w-10 h-10 bg-[#4ade80]/10 rounded-full flex items-center justify-center text-[#4ade80]">
                        <CheckCircle2 size={24} />
                      </div>
                      <div>
                        <h3 className="font-bold text-lg">Ported Successfully!</h3>
                        <p className="text-sm text-gray-500">Document is now in your Google Drive</p>
                      </div>
                    </div>

                    <div className="space-y-4">
                      <div className="bg-gray-50 p-4 rounded-2xl flex items-center justify-between">
                        <div className="flex items-center gap-3 overflow-hidden">
                          <FileText className="text-gray-400 shrink-0" />
                          <span className="font-medium truncate">{result.file.name}</span>
                        </div>
                        <a 
                          href={result.file.webViewLink} 
                          target="_blank" 
                          rel="noreferrer"
                          className="text-[#7c6af7] hover:text-[#6b59e6] p-2"
                        >
                          <ExternalLink size={18} />
                        </a>
                      </div>

                      <div className="flex gap-3">
                        <button 
                          onClick={() => copyToClipboard(result.downloadLink)}
                          className="flex-1 bg-gray-900 text-white py-4 rounded-2xl font-bold text-sm hover:bg-black transition-all flex items-center justify-center gap-2"
                        >
                          {copied ? "Copied!" : "Copy Download Link"}
                          <Copy size={16} />
                        </button>
                        <a 
                          href={result.downloadLink}
                          className="flex-1 bg-[#7c6af7] text-white py-4 rounded-2xl font-bold text-sm hover:bg-[#6b59e6] transition-all flex items-center justify-center gap-2"
                        >
                          Download Now
                          <ExternalLink size={16} />
                        </a>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          )}
        </div>
      </main>

      {/* Footer Info */}
      <footer className="max-w-5xl mx-auto px-6 pb-8 text-center">
        <p className="text-xs text-gray-400 leading-relaxed">
          This tool is for personal use with your own subscriptions. <br />
          Always respect copyright and terms of service of the source platforms.
        </p>
      </footer>
    </div>
  );
}
