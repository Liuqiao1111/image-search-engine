import React, { useState } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { Button, Space } from 'antd';
import { PlusOutlined, DownOutlined } from '@ant-design/icons';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import Login from './components/Login';
import ProtectedRoute from './components/ProtectedRoute';
import UserMenu from './components/UserMenu';
import { ProductUpload } from './components/ProductUpload';
import { ProductSearch } from './components/ProductSearch';
import ProductDetails from './components/ProductDetails';
import OrderManagement from './components/OrderManagement';
import CustomerManagement from './components/CustomerManagement';
import OrderCreation from './components/OrderCreation';
import AIVirtualTryOn from './components/AIVirtualTryOn';
import UserManagement from './components/UserManagement';

// 主应用内容组件
const AppContent: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'search' | 'upload' | 'orders' | 'customers' | 'virtualTryOn' | 'users'>('search');
  const [isOrderCreationVisible, setIsOrderCreationVisible] = useState(false);
  const [editingOrder, setEditingOrder] = useState<any>(null);
  const { hasPermission, isAuthenticated } = useAuth();

  const handleOrderCreate = async (orderData: any) => {
    setIsOrderCreationVisible(false);
    setEditingOrder(null);
    if (activeTab === 'orders') {
      window.location.reload();
    }
  };

  const handleEditOrder = (order: any) => {
    setEditingOrder(order);
    setIsOrderCreationVisible(true);
  };

  // 如果未认证，不渲染主应用内容
  if (!isAuthenticated) {
    return null;
  }

  // 根据权限过滤标签页
  const getVisibleTabs = () => {
    const tabs = [
      { key: 'search', label: '搜索商品', permission: 'product.read' },
      { key: 'upload', label: '添加商品', permission: 'product.create' },
      { key: 'virtualTryOn', label: 'AI试衣', permission: 'product.read' },
      { key: 'orders', label: '查看订单', permission: 'order.read' },
      { key: 'customers', label: '查看客户', permission: 'customer.read' },
      { key: 'users', label: '用户管理', permission: 'user.manage' },
    ];

    return tabs.filter(tab => hasPermission(tab.permission));
  };

  const visibleTabs = getVisibleTabs();

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white shadow">
        <div className="max-w-full mx-auto py-6 px-4 flex justify-between items-center">
          <h1 className="text-3xl font-bold text-gray-900">商品图像搜索系统</h1>
          <Space>
            {hasPermission('order.create') && (
              <Button
                type="primary"
                onClick={() => setIsOrderCreationVisible(!isOrderCreationVisible)}
                icon={<PlusOutlined />}
              >
                {isOrderCreationVisible ? '收起订单' : '创建订单'}
                <DownOutlined 
                  style={{ 
                    transform: isOrderCreationVisible ? 'rotate(180deg)' : 'rotate(0deg)', 
                    transition: 'transform 0.3s' 
                  }} 
                />
              </Button>
            )}
            <UserMenu />
          </Space>
        </div>
      </header>

      {/* 订单创建下拉区域 */}
      {isOrderCreationVisible && hasPermission('order.create') && (
        <div className="bg-white shadow-lg border-b">
          <div className="max-w-full mx-auto px-4 py-4">
            <OrderCreation onOrderCreate={handleOrderCreate} editingOrder={editingOrder} />
          </div>
        </div>
      )}

      <div className="flex">
        <main className="flex-1 py-6 px-6">
          <div className="mb-6">
            <div className="border-b border-gray-200">
              <nav className="-mb-px flex">
                {visibleTabs.map((tab) => (
                  <button
                    key={tab.key}
                    onClick={() => setActiveTab(tab.key as any)}
                    className={`${
                      activeTab === tab.key
                        ? 'border-blue-500 text-blue-600'
                        : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                    } flex-1 py-4 px-1 text-center border-b-2 font-medium`}
                  >
                    {tab.label}
                  </button>
                ))}
              </nav>
            </div>
          </div>

          <div className="bg-white shadow rounded-lg">
            {activeTab === 'search' && hasPermission('product.read') && <ProductSearch />}
            {activeTab === 'upload' && hasPermission('product.create') && (
              <ProtectedRoute requiredPermission="product.create">
                <ProductUpload />
              </ProtectedRoute>
            )}
            {activeTab === 'virtualTryOn' && hasPermission('product.read') && <AIVirtualTryOn />}
            {activeTab === 'orders' && hasPermission('order.read') && (
              <ProtectedRoute requiredPermission="order.read">
                <OrderManagement onEditOrder={handleEditOrder} />
              </ProtectedRoute>
            )}
            {activeTab === 'customers' && hasPermission('customer.read') && (
              <ProtectedRoute requiredPermission="customer.read">
                <CustomerManagement />
              </ProtectedRoute>
            )}
            {activeTab === 'users' && hasPermission('user.manage') && (
              <ProtectedRoute requiredPermission="user.manage">
                <UserManagement />
              </ProtectedRoute>
            )}
          </div>
        </main>
      </div>
    </div>
  );
};

function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/product/:id" element={
          <ProtectedRoute requiredPermission="product.read">
            <ProductDetails />
          </ProtectedRoute>
        } />
        <Route path="/" element={
          <ProtectedRoute>
            <AppContent />
          </ProtectedRoute>
        } />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AuthProvider>
  );
}

export default App;