import React, { useState, useRef } from 'react';
import { Image, Video, Hash, Link as LinkIcon, Sparkles, X } from 'lucide-react';
import { collection, setDoc, serverTimestamp, doc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { extractHashtags } from '../utils/helpers';

interface CreatePostProps {
  onPostCreated?: () => void;
}

export const CreatePost: React.FC<CreatePostProps> = ({ onPostCreated }) => {
  const { userProfile } = useAuth();
  const [content, setContent] = useState('');
  const [mediaUrl, setMediaUrl] = useState('');
  const [mediaType, setMediaType] = useState<'image' | 'video' | 'none'>('none');
  const [showUrlInput, setShowUrlInput] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [loading, setLoading] = useState(false);
  
  const fileInputRef = useRef<HTMLInputElement>(null);

  const presetAestheticMedia = [
    { type: 'image', name: 'Ambient Desk', url: 'https://images.unsplash.com/photo-1555066931-4365d14bab8c?auto=format&fit=crop&w=800&q=80' },
    { type: 'image', name: 'Synthwave Neon', url: 'https://images.unsplash.com/photo-1542831371-29b0f74f9713?auto=format&fit=crop&w=800&q=80' },
    { type: 'image', name: 'Cyberpunk Tokyo', url: 'https://images.unsplash.com/photo-1540959733332-eab4deabeeaf?auto=format&fit=crop&w=800&q=80' },
    { type: 'image', name: 'Cozy Rain', url: 'https://images.unsplash.com/photo-1515694346937-94d85e41e6f0?auto=format&fit=crop&w=800&q=80' },
    { type: 'video', name: 'Abstract Art Loop', url: 'https://assets.mixkit.co/videos/preview/mixkit-fluid-colors-mix-underwater-43391-large.mp4' },
    { type: 'video', name: 'Cozy Rain in Coffee Shop', url: 'https://assets.mixkit.co/videos/preview/mixkit-rain-drops-on-window-glass-of-a-cafe-33156-large.mp4' },
  ];

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFile(e.dataTransfer.files[0]);
    }
  };

  const processFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = (uploadEvent) => {
      if (uploadEvent.target?.result) {
        const isVideo = file.type.startsWith('video/');
        setMediaUrl(uploadEvent.target.result as string);
        setMediaType(isVideo ? 'video' : 'image');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleFile = (file: File) => {
    // Check file size, limit inline base64 to 250KB for firestore efficiency
    if (file.size > 256000) {
      alert("File is too large! Please upload images/videos smaller than 250KB to maintain system speed, or paste a direct URL below.");
      return;
    }
    processFile(file);
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      handleFile(e.target.files[0]);
    }
  };

  const handleAddPreset = (url: string, type: string) => {
    setMediaUrl(url);
    setMediaType(type as 'image' | 'video');
    setShowUrlInput(false);
  };

  const handleClearMedia = () => {
    setMediaUrl('');
    setMediaType('none');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim() && mediaUrl === '') return;
    if (!userProfile) return;

    setLoading(true);
    const postTags = extractHashtags(content);
    const newPostId = `post_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;

    const postPayload = {
      postId: newPostId,
      authorId: userProfile.uid,
      authorName: userProfile.displayName || 'Anonymous User',
      authorUsername: userProfile.username || 'anonymous_user',
      authorPhoto: userProfile.photoURL || '',
      content: content.trim(),
      mediaUrl: mediaUrl || '',
      mediaType: mediaType || 'none',
      tags: postTags,
      likesCount: 0,
      commentsCount: 0,
      createdAt: serverTimestamp(),
    };

    const writePath = `posts/${newPostId}`;
    try {
      await setDoc(doc(db, 'posts', newPostId), postPayload);
      setContent('');
      handleClearMedia();
      if (onPostCreated) onPostCreated();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, writePath);
    } finally {
      setLoading(false);
    }
  };

  const detectedTags = extractHashtags(content);

  return (
    <div id="create-post-card" className="bg-white/10 backdrop-blur-md border border-white/20 rounded-3xl p-6 shadow-2xl transition-all">
      <form onSubmit={handleSubmit}>
        {/* Author details / input */}
        <div className="flex gap-4">
          <img
            src={userProfile?.photoURL || 'https://api.dicebear.com/7.x/adventurer/svg?seed=guest'}
            alt="My Profile Avatar"
            className="w-10 h-10 rounded-full object-cover border border-white/10"
          />
          <div className="flex-1">
            <textarea
              className="w-full text-white placeholder-white/30 border-none outline-none resize-none min-h-[90px] pt-1 text-sm sm:text-base leading-relaxed bg-transparent"
              placeholder={`Share what's on your mind, #tags...`}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              disabled={loading}
            />
          </div>
        </div>

        {/* Dynamic media preview */}
        {mediaUrl && (
          <div className="relative mt-3 rounded-2xl overflow-hidden border border-white/10 aspect-video bg-black/40 flex items-center justify-center">
            {mediaType === 'image' && (
              <img src={mediaUrl} alt="Upload Preview" className="w-full h-full object-cover" />
            )}
            {mediaType === 'video' && (
              <video src={mediaUrl} controls className="w-full h-full object-contain" />
            )}
            <button
              type="button"
              id="clear-media-btn"
              onClick={handleClearMedia}
              className="absolute top-2 right-2 bg-black/60 hover:bg-black/80 text-white rounded-full p-1.5 transition-colors"
            >
              <X size={16} />
            </button>
          </div>
        )}

        {/* Display parsed tags */}
        {detectedTags.length > 0 && (
          <div id="detected-tags-list" className="flex flex-wrap gap-1.5 mt-3 pt-2 border-t border-dashed border-white/10">
            {detectedTags.map((tag) => (
              <span key={tag} className="inline-flex items-center gap-0.5 text-xs font-semibold text-pink-300 bg-pink-500/20 px-2.5 py-1 rounded-full border border-pink-500/30">
                <Hash size={10} />
                {tag}
              </span>
            ))}
          </div>
        )}

        {/* Upload tools */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mt-4 pt-3 border-t border-white/10">
          <div className="flex items-center gap-2 sm:gap-3">
            {/* Native Attach File */}
            <button
              type="button"
              id="btn-trigger-upload-image"
              title="Attach Image"
              onClick={() => {
                setMediaType('image');
                fileInputRef.current?.click();
              }}
              className="inline-flex p-2 text-white/60 hover:text-white hover:bg-white/10 rounded-xl transition-colors cursor-pointer"
            >
              <Image size={20} />
            </button>
            <button
              type="button"
              id="btn-trigger-upload-video"
              title="Attach Video"
              onClick={() => {
                setMediaType('video');
                fileInputRef.current?.click();
              }}
              className="inline-flex p-2 text-white/60 hover:text-white hover:bg-white/10 rounded-xl transition-colors cursor-pointer"
            >
              <Video size={20} />
            </button>
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileInputChange}
              accept={mediaType === 'video' ? 'video/*' : 'image/*'}
              className="hidden"
            />

            {/* Direct URL entry */}
            <button
              type="button"
              id="btn-toggle-url"
              title="Paste Direct Link"
              onClick={() => setShowUrlInput(!showUrlInput)}
              className="inline-flex p-2 text-white/60 hover:text-white hover:bg-white/10 rounded-xl transition-colors"
            >
              <LinkIcon size={20} />
            </button>
          </div>

          <button
            type="submit"
            id="publish-post-btn"
            disabled={loading || (!content.trim() && !mediaUrl)}
            className="px-6 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-pink-500 to-purple-600 hover:from-pink-600 hover:to-purple-700 disabled:opacity-40 rounded-full transition-all shadow-lg shadow-pink-500/20 flex items-center justify-center gap-1.5 cursor-pointer"
          >
            {loading ? (
              <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
            ) : (
              <>
                <Sparkles size={16} />
                Publish Post
              </>
            )}
          </button>
        </div>

        {/* Drag and drop panel or preset options */}
        {showUrlInput && (
          <div id="url-presets-panel" className="mt-3 bg-white/5 rounded-2xl p-4 border border-white/15 flex flex-col gap-2.5">
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Paste media link URL (e.g. Unsplash, raw MP4)..."
                onChange={(e) => {
                  setMediaUrl(e.target.value);
                  setMediaType(e.target.value.endsWith('.mp4') ? 'video' : 'image');
                }}
                className="flex-1 bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-xs text-white outline-none focus:bg-white/10 focus:border-pink-500 text-sm placeholder-white/20"
              />
              <button
                type="button"
                onClick={() => setShowUrlInput(false)}
                className="bg-white/10 hover:bg-white/20 px-4 py-2 rounded-xl text-xs font-semibold text-white transition-all"
              >
                Apply
              </button>
            </div>
            {/* Presets Grid */}
            <div>
              <p className="text-[10px] font-bold text-white/40 tracking-wider mb-2">TRY POPULAR CREATIVE PRESETS</p>
              <div id="preset-media-list" className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {presetAestheticMedia.map((preset) => (
                  <button
                    key={preset.name}
                    type="button"
                    onClick={() => handleAddPreset(preset.url, preset.type)}
                    className="flex flex-col text-left border border-white/10 hover:border-pink-500/50 rounded-xl overflow-hidden bg-white/5 hover:bg-white/10 hover:shadow-lg transition-all"
                  >
                    {preset.type === 'image' ? (
                      <img src={preset.url} alt={preset.name} className="w-full h-11 object-cover" />
                    ) : (
                      <div className="w-full h-11 bg-slate-950 flex items-center justify-center text-pink-400">
                        <Video size={14} />
                      </div>
                    )}
                    <span className="text-[10px] text-white/50 font-medium px-2 py-1 block truncate">
                      {preset.name}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Drag & drop helper box */}
        <div
          onDragEnter={handleDrag}
          onDragOver={handleDrag}
          onDragLeave={handleDrag}
          onDrop={handleDrop}
          className={`mt-4 p-4 rounded-2xl border border-dashed text-center transition-all ${
            dragActive
              ? 'border-pink-500 bg-pink-500/10'
              : 'border-white/10 bg-white/5 hover:bg-white/10'
          }`}
        >
          <p className="text-xs text-white/40 select-none">
            💡 Drag & Drop any photo/video here directly (supports up to 250KB)
          </p>
        </div>
      </form>
    </div>
  );
};
