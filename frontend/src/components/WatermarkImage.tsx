import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Image as AntImage } from 'antd';

interface WatermarkImageProps {
  src: string;
  alt?: string;
  watermarkText?: string;
  showWatermark?: boolean;
  width?: number;
  height?: number;
  style?: React.CSSProperties;
  preview?: boolean | {
    mask?: React.ReactNode;
    toolbarRender?: any;
    imageRender?: any;
  };
  className?: string;
  onLoad?: () => void;
  onError?: () => void;
}

export const WatermarkImage: React.FC<WatermarkImageProps> = ({
  src,
  alt = '图片',
  watermarkText = '',
  showWatermark = false,
  width = 80,
  height = 80,
  style = {},
  preview = true,
  className,
  onLoad,
  onError
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [processedImageUrl, setProcessedImageUrl] = useState<string>(src);
  const [isImageLoaded, setIsImageLoaded] = useState(false);

  // 生成带水印的图片
  const generateWatermarkedImage = useCallback(async (imageUrl: string, watermark: string): Promise<string> => {
    return new Promise((resolve, reject) => {
      const canvas = canvasRef.current;
      if (!canvas) {
        resolve(imageUrl);
        return;
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(imageUrl);
        return;
      }

      // Use the browser's Image constructor, not AntD's component
      const img = new window.Image();
      img.crossOrigin = 'anonymous'; // 处理跨域问题
      
      img.onload = () => {
        // 设置canvas尺寸为原图尺寸
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;

        // 绘制原图
        ctx.drawImage(img, 0, 0);

        if (watermark && showWatermark) {
          // 设置水印样式
          const fontSize = Math.max(Math.min(img.naturalWidth / 15, 72), 24); // 根据图片宽度自适应字体大小
          ctx.font = `bold ${fontSize}px Consolas, Monaco, monospace`;
          ctx.letterSpacing = '2px';
          
          // 计算水印位置
          const padding = fontSize * 0.8;
          const x = img.naturalWidth - padding;
          const y = padding;
          
          // 绘制水印背景（白色描边效果）
          ctx.strokeStyle = 'white';
          ctx.lineWidth = fontSize / 12;
          ctx.textAlign = 'right';
          ctx.textBaseline = 'top';
          ctx.strokeText(watermark, x, y);
          
          // 绘制水印文字（黑色）
          ctx.fillStyle = 'black';
          ctx.fillText(watermark, x, y);
        }

        // 生成新的图片URL
        const newImageUrl = canvas.toDataURL('image/png', 0.9);
        resolve(newImageUrl);
      };

      img.onerror = () => {
        reject(new Error('图片加载失败'));
      };

      img.src = imageUrl;
    });
  }, [showWatermark]);

  // 处理图片更新
  useEffect(() => {
    if (!src) {
      setProcessedImageUrl('');
      return;
    }

    if (!showWatermark || !watermarkText) {
      setProcessedImageUrl(src);
      setIsImageLoaded(true);
      return;
    }

    generateWatermarkedImage(src, watermarkText)
      .then((newUrl) => {
        setProcessedImageUrl(newUrl);
        setIsImageLoaded(true);
        onLoad && onLoad();
      })
      .catch((error) => {
        console.error('水印处理失败:', error);
        setProcessedImageUrl(src);
        setIsImageLoaded(true);
        onError && onError();
      });
  }, [src, watermarkText, showWatermark, generateWatermarkedImage, onLoad, onError]);

  const imageStyle: React.CSSProperties = {
    objectFit: 'cover',
    ...style
  };

  const renderPreview = () => {
    if (typeof preview === 'boolean' && !preview) {
      return false;
    }

    if (typeof preview === 'object') {
      // 如果有自定义的imageRender，使用处理后的图片URL
      const customPreview = {
        ...preview,
        imageRender: preview.imageRender ? () => preview.imageRender(processedImageUrl) : undefined
      };
      return customPreview;
    }

    // 默认预览配置，显示处理后的图片
    return {
      toolbarRender: (_: any, { transform: { scale } }: any) => (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ color: 'white', fontSize: '12px' }}>
            缩放: {(scale * 100).toFixed(0)}%
          </span>
        </div>
      )
    };
  };

  return (
    <>
      {/* 隐藏的canvas用于图片处理 */}
      <canvas
        ref={canvasRef}
        style={{ display: 'none' }}
      />
      
      {/* 显示处理后的图片 */}
      <AntImage
        src={processedImageUrl}
        alt={alt}
        width={width}
        height={height}
        style={imageStyle}
        preview={renderPreview()}
        className={className}
        onLoad={() => {
          setIsImageLoaded(true);
          onLoad && onLoad();
        }}
        onError={() => {
          onError && onError();
        }}
        placeholder={!isImageLoaded}
      />
    </>
  );
};

export default WatermarkImage;
