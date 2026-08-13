import React, { useState } from 'react';
import { useFileStore } from '../../stores/fileStore';

function formatSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / Math.pow(1024, i)).toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

function formatDate(iso?: string): string {
  if (!iso) return '未知';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '未知';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const ImageViewer: React.FC = () => {
  const { currentImage } = useFileStore();
  const [dimensions, setDimensions] = useState<{ w: number; h: number } | null>(null);

  if (!currentImage) {
    return (
      <div className="image-viewer">
        <div className="code-empty">
          <div className="empty-icon">🖼️</div>
          <h3>图片查看器</h3>
          <p>从文件浏览器中选择一个图片文件查看</p>
        </div>
      </div>
    );
  }

  const img = currentImage;
  const typeLabel = img.mime.replace('image/', '').toUpperCase();

  return (
    <div className="image-viewer">
      <div className="image-toolbar">
        <span className="code-file-info">🖼️ {img.name}</span>
        <span className="image-meta-badge">{typeLabel} · {formatSize(img.size)}</span>
      </div>

      <div className="image-body">
        <div className="image-canvas">
          <img
            key={img.path}
            src={img.dataUrl}
            alt={img.name}
            className="image-display"
            onLoad={(e) => {
              const el = e.currentTarget;
              setDimensions({ w: el.naturalWidth, h: el.naturalHeight });
            }}
          />
        </div>

        <div className="image-info-panel">
          <h4>图片信息</h4>
          <div className="image-info-grid">
            <div className="image-info-item">
              <span className="image-info-label">文件名</span>
              <span className="image-info-value" title={img.name}>{img.name}</span>
            </div>
            <div className="image-info-item">
              <span className="image-info-label">类型</span>
              <span className="image-info-value">{typeLabel} ({img.extension || '无扩展名'})</span>
            </div>
            <div className="image-info-item">
              <span className="image-info-label">分辨率</span>
              <span className="image-info-value">
                {dimensions ? `${dimensions.w} × ${dimensions.h} px` : '读取中...'}
              </span>
            </div>
            <div className="image-info-item">
              <span className="image-info-label">文件大小</span>
              <span className="image-info-value">{formatSize(img.size)}</span>
            </div>
            <div className="image-info-item">
              <span className="image-info-label">创建时间</span>
              <span className="image-info-value">{formatDate(img.createdAt)}</span>
            </div>
            <div className="image-info-item">
              <span className="image-info-label">更新时间</span>
              <span className="image-info-value">{formatDate(img.modifiedAt)}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ImageViewer;
