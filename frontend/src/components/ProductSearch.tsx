import React, { useState } from 'react';
// import { Link } from 'react-router-dom';
import { getProducts, getProductById, API_BASE_URL, ProductInfo } from '../services/api';
import { Input, Card, Image, Descriptions, message } from 'antd';

export const ProductSearch: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [product, setProduct] = useState<ProductInfo | null>(null);
  const [nameQuery, setNameQuery] = useState('');
  const [idQuery, setIdQuery] = useState('');
  const [nameResults, setNameResults] = useState<ProductInfo[]>([]);

  const handleIdSearch = async (value?: string) => {
    const productId = (value ?? idQuery).trim();
    if (!productId) {
      message.warning('请输入商品ID');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const data = await getProductById(productId);
      setProduct(data);
      setNameResults([]);
    } catch (err) {
      setProduct(null);
      setError(err instanceof Error ? err.message : '搜索失败');
      message.error(err instanceof Error ? err.message : '搜索失败');
    } finally {
      setLoading(false);
      setIdQuery(''); // 自动清除
    }
  };

  const handleNameSearch = async (value?: string) => {
    const q = (value ?? nameQuery).trim();
    if (!q) {
      message.warning('请输入商品名称');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const all = await getProducts();
      const filtered = (all || []).filter(p => (p.name || '').toString().toLowerCase().includes(q.toLowerCase()));
      setNameResults(filtered);
      setProduct(null);
    } catch (err) {
      setNameResults([]);
      setError(err instanceof Error ? err.message : '搜索失败');
      message.error(err instanceof Error ? err.message : '搜索失败');
    } finally {
      setLoading(false);
      setNameQuery(''); // 自动清除
    }
  };

  const getFirstImageUrl = (p: ProductInfo): string => {
    try {
      // good_img 可能是数组或JSON字符串
      const raw: any[] = Array.isArray(p.good_img)
        ? (p.good_img as any[])
        : (p.good_img ? JSON.parse(p.good_img as unknown as string) : []);
      if (!raw || raw.length === 0) return '';
      const first = typeof raw[0] === 'string' ? raw[0] : raw[0]?.url;
      return first ? `${API_BASE_URL}${first}` : '';
    } catch {
      return '';
    }
  };

  return (
    <div className="max-w-4xl mx-auto p-4">
      <h2 className="text-2xl font-bold mb-4">搜索商品</h2>

      <div className="mb-4 flex gap-3 flex-col sm:flex-row">
        <Input.Search
          placeholder="商品ID搜索"
          enterButton="搜索"
          size="large"
          loading={loading}
          value={idQuery}
          onChange={(e) => setIdQuery(e.target.value)}
          onSearch={handleIdSearch}
          allowClear
        />
        <Input.Search
          placeholder="商品名称搜索"
          enterButton="搜索"
          size="large"
          loading={loading}
          value={nameQuery}
          onChange={(e) => setNameQuery(e.target.value)}
          onSearch={handleNameSearch}
          allowClear
        />
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-4">
          <div className="flex items-start">
            <div className="flex-shrink-0">
              <svg className="w-5 h-5 text-red-400" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
              </svg>
            </div>
            <div className="ml-3">
              <h3 className="text-sm font-medium text-red-800">操作失败</h3>
              <div className="mt-2 text-sm text-red-700">
                <p>{error}</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 名称搜索结果列表 */}
      {nameResults && nameResults.length > 0 && (
        <div className="mb-8">
          <h3 className="text-xl font-semibold mb-4">搜索结果</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {nameResults.map((p) => {
              const thumb = getFirstImageUrl(p);
              return (
                <div
                  key={String(p.id)}
                  className="border rounded-lg overflow-hidden shadow-sm hover:shadow-md transition-shadow duration-200 cursor-pointer"
                  onClick={() => window.open(`/product/${p.id}`, '_blank')}
                >
                  <div className="w-full h-48 bg-gray-100 flex items-center justify-center">
                    {thumb ? (
                      <img src={thumb} alt={`缩略图 ${p.id}`} className="max-w-full max-h-full object-contain" />
                    ) : (
                      <span className="text-gray-400 text-sm">无图片</span>
                    )}
                  </div>
                  <div className="p-4">
                    <p className="text-sm text-gray-700 mb-1">产品ID: {p.id}</p>
                    <p className="text-sm text-gray-600 mb-1">名称: {p.name}</p>
                    <p className="text-lg font-bold text-blue-600">{typeof p.sale_price === 'number' ? `¥${p.sale_price.toFixed(2)}` : ''}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {product && (
        <Card>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <h3 className="text-xl font-bold mb-4">商品图片</h3>
              <div className="grid grid-cols-2 gap-2">
                {product.good_img && (() => {
                  const raw = Array.isArray(product.good_img)
                    ? (product.good_img as (string | { url: string })[])
                    : (product.good_img ? JSON.parse(product.good_img as string) : []);
                  return (raw as (string | { url: string })[]).map((img: string | { url: string }, index: number) => {
                    const path = typeof img === 'string' ? img : img.url;
                    return (
                      <Image
                        key={index}
                        src={`${API_BASE_URL}${path}`}
                        alt={`商品图片 ${index + 1}`}
                        style={{ width: '100%', height: 'auto' }}
                      />
                    );
                  });
                })()}
              </div>
              {product.size_img && (
                <>
                  <h3 className="text-xl font-bold my-4">尺码图片</h3>
                  <div className="grid grid-cols-2 gap-2">
                    {(() => {
                      const sizeRaw = Array.isArray(product.size_img)
                        ? (product.size_img as (string | { url: string })[])
                        : (product.size_img ? JSON.parse(product.size_img as string) : []);
                      return (sizeRaw as (string | { url: string })[]).map((img: string | { url: string }, index: number) => {
                        const path = typeof img === 'string' ? img : img.url;
                        return (
                          <Image
                            key={index}
                            src={`${API_BASE_URL}${path}`}
                            alt={`尺码图片 ${index + 1}`}
                            style={{ width: '100%', height: 'auto' }}
                          />
                        );
                      });
                    })()}
                  </div>
                </>
              )}
            </div>

            <div>
              <Descriptions title="商品信息" bordered column={1}>
                <Descriptions.Item label="商品ID">{product.id}</Descriptions.Item>
                <Descriptions.Item label="商品名称">{product.name}</Descriptions.Item>
                <Descriptions.Item label="销售价">{product.sale_price}</Descriptions.Item>
                <Descriptions.Item label="货号">{product.product_code}</Descriptions.Item>
                <Descriptions.Item label="图案">{product.pattern}</Descriptions.Item>
                <Descriptions.Item label="裙长">{product.skirt_length}</Descriptions.Item>
                <Descriptions.Item label="衣长">{product.clothing_length}</Descriptions.Item>
                <Descriptions.Item label="风格">{product.style}</Descriptions.Item>
                <Descriptions.Item label="裤长">{product.pants_length}</Descriptions.Item>
                <Descriptions.Item label="袖长">{product.sleeve_length}</Descriptions.Item>
                <Descriptions.Item label="流行元素">{product.fashion_elements}</Descriptions.Item>
                <Descriptions.Item label="工艺">{product.craft}</Descriptions.Item>
                <Descriptions.Item label="上市年份/季节">{product.launch_season}</Descriptions.Item>
                <Descriptions.Item label="主面料成分">{product.main_material}</Descriptions.Item>
                <Descriptions.Item label="颜色">{product.color}</Descriptions.Item>
                <Descriptions.Item label="尺码">{product.size}</Descriptions.Item>
                <Descriptions.Item label="工厂名称">{product.factory_name}</Descriptions.Item>
                <Descriptions.Item label="描述">{product.description}</Descriptions.Item>
              </Descriptions>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
};

export default ProductSearch;
