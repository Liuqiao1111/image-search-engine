import React, { useState, useEffect } from 'react';
import { Modal, Select, message, Table, Button, Popconfirm, Space, Input, Upload, DatePicker, Form } from 'antd';
import { SearchOutlined, UploadOutlined, SortAscendingOutlined, SortDescendingOutlined, FileAddOutlined } from '@ant-design/icons';
import type { TablePaginationConfig, SorterResult, Key } from 'antd/es/table/interface';
import ExcelJS from 'exceljs';
import type { Dayjs } from 'dayjs';
import { updateOrderNotes, generateSupplyFromOrders } from '../services/api';
import { deleteOrder, updateOrderStatus, importOrders } from '../services/orderApi';

interface Order {
  id: string;
  customer_name: string;
  customer_id: string;
  products: {
    product_id: string;
    name: string;
    quantity: number;
    price: number;
    color?: string;
    size?: string;
    good_img?: string;
  }[];
  total_amount: number;
  status: 'unpaid' | 'paid' | 'unpurchased' | 'purchased' | 'unshipped' | 'shipped' | 'returned' | 'exchanged';
  created_at: string;
  updated_at: string;
  shipping_address?: string;
  customer_phone?: string;
  tracking_number?: string;
  shipping_company?: string;
  internal_notes?: string;
  customer_notes?: string;
}


import { API_BASE_URL } from '../services/api';

interface OrderManagementProps {
  onEditOrder?: (order: Order) => void;
}

export const OrderManagement: React.FC<OrderManagementProps> = () => {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [isModalVisible, setIsModalVisible] = useState(false);
  const [pagination, setPagination] = useState({
    current: 1,
    pageSize: 10,
    total: 0
  });
  const [sortField, setSortField] = useState('created_at');
  const [sortOrder, setSortOrder] = useState<'ascend' | 'descend'>('descend');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [selectedRowKeys, setSelectedRowKeys] = useState<React.Key[]>([]);
  const [searchText, setSearchText] = useState('');
  const [searchedColumn, setSearchedColumn] = useState('');
  const [dateRange, setDateRange] = useState<[Dayjs | null, Dayjs | null] | null>(null);
  const [customerIdSearch, setCustomerIdSearch] = useState('');
  const [isEditNotesVisible, setIsEditNotesVisible] = useState(false);
  const [editCustomerNotes, setEditCustomerNotes] = useState('');
  const [editInternalNotes, setEditInternalNotes] = useState('');
  const [orderIdSearch, setOrderIdSearch] = useState('');
  const [productSearch, setProductSearch] = useState('');
  const [batchStatusValue, setBatchStatusValue] = useState<string>('');
  const [topSearchInput, setTopSearchInput] = useState('');
  const [topSearchType, setTopSearchType] = useState<'orderId' | 'product' | null>(null);
  const [displayOrders, setDisplayOrders] = useState<Order[]>([]);
  const [globalOrderIdSearch, setGlobalOrderIdSearch] = useState('');
  const [globalProductIdSearch, setGlobalProductIdSearch] = useState('');

  // 获取订单列表
  const fetchOrders = async (
    page = pagination.current,
    pageSize = pagination.pageSize
  ) => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: page.toString(),
        per_page: pageSize.toString()
      });

      // 如果有状态筛选，添加到查询参数
      if (statusFilter) {
        params.append('status', statusFilter);
      }

      // 如果有日期范围筛选，添加到查询参数
      if (dateRange && dateRange[0] && dateRange[1]) {
        params.append('start_date', dateRange[0].format('YYYY-MM-DD'));
        params.append('end_date', dateRange[1].format('YYYY-MM-DD'));
      }

      // 排序参数
      if (sortField) {
        params.append('sort', sortField);
      }
      if (sortOrder) {
        params.append('order', sortOrder === 'ascend' ? 'asc' : 'desc');
      }

      // 客户ID搜索参数
      if (customerIdSearch && customerIdSearch.trim() !== '') {
        params.append('customer_id', customerIdSearch.trim());
      }

      // 全局订单ID搜索参数
      if (globalOrderIdSearch && globalOrderIdSearch.trim() !== '') {
        params.append('id', globalOrderIdSearch.trim());
      }

      // 全局商品ID搜索参数
      if (globalProductIdSearch && globalProductIdSearch.trim() !== '') {
        params.append('product_id', globalProductIdSearch.trim());
      }


      const token = localStorage.getItem('access_token');
      const headers: Record<string, string> = {
        'Accept': 'application/json',
        'Content-Type': 'application/json',
      };
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }
      
      const response = await fetch(`${API_BASE_URL}/api/orders?${params.toString()}`, {
        method: 'GET',
        headers,
      });
      
      if (!response.ok) {
        throw new Error('获取订单列表失败');
      }
      const data = await response.json();
      setOrders(data.orders || []);
      setDisplayOrders(data.orders || []);
      setPagination(prev => ({
        ...prev,
        current: data.current_page,
        pageSize: pageSize,
        total: data.total
      }));
    } catch (error) {
      console.error('获取订单失败:', error);
      message.error('获取订单列表失败');
    } finally {
      setLoading(false);
    }
  };

  // 处理表格变化（排序、分页）
  const handleTableChange = (
    pagination: TablePaginationConfig,
    filters: Record<string, any>,
    sorter: SorterResult<Order> | SorterResult<Order>[]
  ) => {
    // 处理状态筛选
    const statusFilterValue = filters.status?.[0] as string;
    setStatusFilter(statusFilterValue || '');

    // 处理分页
    const newPagination = {
      current: pagination.current || 1,
      pageSize: pagination.pageSize || 10,
      total: pagination.total || 0
    };
    setPagination(newPagination);

    // 处理排序
    if (!Array.isArray(sorter)) {
      const { field, order } = sorter;
      setSortField(field as string);
      setSortOrder(order as 'ascend' | 'descend');
    }

    // 重新获取数据
    fetchOrders(newPagination.current, newPagination.pageSize);
  };

  // 删除订单
  const handleDeleteOrder = async (orderId: number) => {
    try {
      await deleteOrder(orderId);
      message.success('订单删除成功');
      // 重新加载订单列表
      fetchOrders(pagination.current, pagination.pageSize);
    } catch (error) {
      if (error instanceof Error) {
        console.error('删除订单时出错:', error);
        message.error(error.message);
      } else {
        message.error('删除订单失败');
      }
    }
  };

  const handleStatusChange = async (orderId: number, newStatus: string) => {
    try {
      await updateOrderStatus(orderId, newStatus);
      // 刷新订单列表
      fetchOrders();
      
      // 如果状态改为"已发货"，提示用户供应记录也已自动更新
      if (newStatus === 'shipped') {
        message.success('订单状态已更新为"已发货"，对应的供应记录已自动标记为"已到货"', 5);
      } else {
        message.success('订单状态更新成功');
      }
    } catch (error) {
      console.error('更新订单状态时出错:', error);
      message.error(error instanceof Error ? error.message : '更新订单状态失败');
    }
  };

  // 批量修改状态
  const handleBatchStatusChange = async () => {
    if (selectedRowKeys.length === 0) {
      message.warning('请先选择要修改状态的订单');
      return;
    }
    if (!batchStatusValue) {
      message.warning('请选择要修改的状态');
      return;
    }

    try {
      // 批量更新选中订单的状态
      await Promise.all(
        selectedRowKeys.map(orderId => 
          updateOrderStatus(parseInt(orderId.toString()), batchStatusValue)
        )
      );
      
      // 如果批量改为"已发货"，提示用户供应记录也已自动更新
      if (batchStatusValue === 'shipped') {
        message.success(
          `成功更新 ${selectedRowKeys.length} 个订单为"已发货"，对应的供应记录已自动标记为"已到货"`,
          5
        );
      } else {
        message.success(`成功更新 ${selectedRowKeys.length} 个订单的状态`);
      }
      
      setBatchStatusValue('');
      setSelectedRowKeys([]);
      fetchOrders();
    } catch (error) {
      console.error('批量更新订单状态时出错:', error);
      message.error(error instanceof Error ? error.message : '批量更新订单状态失败');
    }
  };

  // 搜索处理函数
  const handleSearch = (selectedKeys: string[], confirm: () => void, dataIndex: string) => {
    confirm();
    setSearchText(selectedKeys[0]);
    setSearchedColumn(dataIndex);
  };

  const handleReset = (clearFilters: () => void) => {
    clearFilters();
    setSearchText('');
  };

  // 一键重置全部筛选条件
  const handleResetAllFilters = () => {
    setStatusFilter('');
    setDateRange(null);
    setSearchText('');
    setSearchedColumn('');
    setSelectedRowKeys([]);
    setCustomerIdSearch('');
    setOrderIdSearch('');
    setProductSearch('');
    setTopSearchInput('');
    setTopSearchType(null);
    setGlobalOrderIdSearch('');
    setGlobalProductIdSearch('');
    setPagination(prev => ({ ...prev, current: 1 }));
    fetchOrders(1, pagination.pageSize);
  };

  // 当订单列表更新时，更新显示订单
  useEffect(() => {
    setDisplayOrders(orders);
  }, [orders]);

  // 监听全局搜索条件变化，触发订单查询
  useEffect(() => {
    if (globalOrderIdSearch || globalProductIdSearch) {
      fetchOrders(1, pagination.pageSize);
    } else if (!globalOrderIdSearch && !globalProductIdSearch && topSearchType === null) {
      // 当搜索条件全部清除时，恢复显示所有订单
      fetchOrders(1, pagination.pageSize);
    }
  }, [globalOrderIdSearch, globalProductIdSearch, topSearchType]);

  // 处理顶部搜索逻辑
  const handleTopSearch = (value: string, type: 'orderId' | 'product') => {
    // 如果切换了搜索类型，清除之前的搜索
    if (topSearchType && topSearchType !== type) {
      setTopSearchInput('');
      setGlobalOrderIdSearch('');
      setGlobalProductIdSearch('');
    }
    
    setTopSearchType(type);
    setTopSearchInput(value);
    
    if (!value.trim()) {
      setTopSearchType(null);
      setGlobalOrderIdSearch('');
      setGlobalProductIdSearch('');
      return;
    }
    
    // 根据搜索类型处理
    if (type === 'orderId') {
      // 订单ID搜索：设置全局搜索参数，由useEffect触发后端API调用
      setGlobalOrderIdSearch(value);
    } else {
      // 商品ID搜索：设置全局搜索参数，由useEffect触发后端API调用
      setGlobalProductIdSearch(value);
    }
  };

  // 清除顶部搜索
  const clearTopSearch = () => {
    setTopSearchInput('');
    setTopSearchType(null);
    setGlobalOrderIdSearch('');
    setGlobalProductIdSearch('');
  };

  const getColumnSearchProps = (dataIndex: string) => ({
    filterDropdown: ({ setSelectedKeys, selectedKeys, confirm, clearFilters }: any) => (
      <div style={{ padding: 8 }}>
        <Input
          placeholder={
            dataIndex === 'customer_info' ? '搜索姓名、电话、地址' : 
            dataIndex === 'customer_id' ? '搜索客户ID' :
            `搜索 ${dataIndex}`
          }
          value={selectedKeys[0]}
          onChange={e => setSelectedKeys(e.target.value ? [e.target.value] : [])}
          onPressEnter={() => handleSearch(selectedKeys as string[], confirm, dataIndex)}
          style={{ marginBottom: 8, display: 'block' }}
        />
        <Space>
          <Button
            type="primary"
            onClick={() => handleSearch(selectedKeys as string[], confirm, dataIndex)}
            size="small"
            style={{ width: 90 }}
          >
            搜索
          </Button>
          <Button
            onClick={() => handleReset(clearFilters)}
            size="small"
            style={{ width: 90 }}
          >
            重置
          </Button>
        </Space>
      </div>
    ),
    filterIcon: (filtered: boolean) => (
      <SearchOutlined style={{ color: filtered ? '#1890ff' : undefined }} />
    ),
    onFilter: (value: string | Key | boolean, record: Order): boolean => {
      if (typeof value === 'string') {
        if (dataIndex === 'customer_info') {
          return (
            record.customer_name?.toString().toLowerCase().includes(value.toLowerCase()) ||
            record.customer_phone?.toString().toLowerCase().includes(value.toLowerCase()) ||
            record.shipping_address?.toString().toLowerCase().includes(value.toLowerCase())
          ) || false;
        } else if (dataIndex === 'customer_id') {
          return record.customer_id?.toString().toLowerCase().includes(value.toLowerCase()) || false;
        }
      }
      return false;
    },
    filteredValue: searchedColumn === dataIndex ? [searchText] : null,
  });

  const columns = [
    {
      title: (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span>订单编号</span>
          <Button
            size="small"
            type="text"
            icon={sortField === 'id' && sortOrder === 'ascend' ? <SortAscendingOutlined /> : <SortDescendingOutlined />}
            onClick={() => {
              setSortField('id');
              setSortOrder(prev => (prev === 'ascend' ? 'descend' : 'ascend'));
              fetchOrders(1, pagination.pageSize);
            }}
            style={{ 
              color: sortField === 'id' ? '#1890ff' : '#666',
              padding: '2px 4px',
              minWidth: 'auto'
            }}
          />
        </div>
      ),
      dataIndex: 'id',
      key: 'id',
      filterDropdown: ({ setSelectedKeys, selectedKeys, confirm, clearFilters }: any) => (
        <div style={{ padding: 8 }}>
          <Input
            placeholder="搜索订单编号"
            value={selectedKeys[0] || orderIdSearch}
            onChange={e => {
              const value = e.target.value;
              setSelectedKeys(value ? [value] : []);
              if (value !== orderIdSearch) {
                setOrderIdSearch(value);
              }
            }}
            onPressEnter={() => {
              const value = (selectedKeys[0] || '').toString();
              setOrderIdSearch(value);
              confirm();
            }}
            style={{ marginBottom: 8, display: 'block' }}
          />
          <Space>
            <Button
              type="primary"
              onClick={() => {
                const value = (selectedKeys[0] || '').toString();
                setOrderIdSearch(value);
                confirm();
              }}
              size="small"
              style={{ width: 90 }}
            >
              搜索
            </Button>
            <Button
              onClick={() => {
                if (clearFilters) clearFilters();
                setSelectedKeys([]);
                setOrderIdSearch('');
                confirm();
              }}
              size="small"
              style={{ width: 90 }}
            >
              重置
            </Button>
          </Space>
        </div>
      ),
      filterIcon: (filtered: boolean) => (
        <SearchOutlined style={{ color: filtered || !!orderIdSearch ? '#1890ff' : undefined }} />
      ),
      onFilter: (value: string | Key | boolean, record: Order): boolean => {
        if (typeof value === 'string') {
          return record.id?.toString().toLowerCase().includes(value.toLowerCase()) || false;
        }
        return false;
      },
      filteredValue: orderIdSearch ? [orderIdSearch] : null,
      render: (text: string, record: Order) => (
        <div>
          <div className="text-sm font-medium text-gray-900">{text}</div>
          {record.internal_notes && (
            <div className="text-sm text-gray-500">备注: {record.internal_notes}</div>
          )}
        </div>
      ),
    },
    {
      title: '客户ID',
      dataIndex: 'customer_id',
      key: 'customer_id',
      filterDropdown: ({ setSelectedKeys, selectedKeys, confirm, clearFilters }: any) => (
        <div style={{ padding: 8 }}>
          <Input
            placeholder="搜索客户ID"
            value={selectedKeys[0] || customerIdSearch}
            onChange={e => {
              const value = e.target.value;
              setSelectedKeys(value ? [value] : []);
              // 实时更新状态，避免不同步
              if (value !== customerIdSearch) {
                setCustomerIdSearch(value);
              }
            }}
            onPressEnter={() => {
              const value = (selectedKeys[0] || '').toString();
              setCustomerIdSearch(value);
              confirm();
              // 立即触发搜索，不依赖useEffect
              fetchOrders(1, pagination.pageSize);
            }}
            style={{ marginBottom: 8, display: 'block' }}
          />
          <Space>
            <Button
              type="primary"
              onClick={() => {
                const value = (selectedKeys[0] || '').toString();
                setCustomerIdSearch(value);
                confirm();
                // 立即触发搜索，不依赖useEffect
                fetchOrders(1, pagination.pageSize);
              }}
              size="small"
              style={{ width: 90 }}
            >
              搜索
            </Button>
            <Button
              onClick={() => {
                if (clearFilters) clearFilters();
                setSelectedKeys([]);
                setCustomerIdSearch('');
                confirm();
                // 立即触发搜索，不依赖useEffect
                fetchOrders(1, pagination.pageSize);
              }}
              size="small"
              style={{ width: 90 }}
            >
              重置
            </Button>
          </Space>
        </div>
      ),
      filterIcon: (filtered: boolean) => (
        <SearchOutlined style={{ color: filtered || !!customerIdSearch ? '#1890ff' : undefined }} />
      ),
      filteredValue: customerIdSearch ? [customerIdSearch] : null,
      render: (text: string, record: Order) => (
        <div>
          <div className="text-sm font-medium text-gray-900">{text}</div>
          {(record.customer_notes || record.internal_notes) && (
            <div className="text-sm text-gray-500">客户备注: {record.customer_notes || record.internal_notes}</div>
          )}
        </div>
      ),
    },
    {
      title: '用户信息',
      dataIndex: 'customer_info',
      key: 'customer_info',
      ...getColumnSearchProps('customer_info'),
      render: (_: string, record: Order) => (
        <div>
          <div className="text-sm font-medium text-gray-900">{record.customer_name}</div>
          {record.customer_phone && (
            <div className="text-sm text-gray-500">
              电话: {record.customer_phone}
            </div>
          )}
          {record.shipping_address && (
            <div className="text-sm text-gray-500">
              地址: {record.shipping_address}
            </div>
          )}
          {record.shipping_company && (
            <div className="text-sm text-gray-500">
              快递公司: {record.shipping_company}
            </div>
          )}
          {record.tracking_number && (
            <div className="text-sm text-gray-500">
              运单号: {record.tracking_number}
            </div>
          )}
        </div>
      ),
    },
    {
      title: '商品信息',
      dataIndex: 'products',
      key: 'products',
      filterDropdown: ({ setSelectedKeys, selectedKeys, confirm, clearFilters }: any) => (
        <div style={{ padding: 8 }}>
          <Input
            placeholder="搜索商品ID或名称"
            value={selectedKeys[0] || productSearch}
            onChange={e => {
              const value = e.target.value;
              setSelectedKeys(value ? [value] : []);
              if (value !== productSearch) {
                setProductSearch(value);
              }
            }}
            onPressEnter={() => {
              const value = (selectedKeys[0] || '').toString();
              setProductSearch(value);
              confirm();
            }}
            style={{ marginBottom: 8, display: 'block' }}
          />
          <Space>
            <Button
              type="primary"
              onClick={() => {
                const value = (selectedKeys[0] || '').toString();
                setProductSearch(value);
                confirm();
              }}
              size="small"
              style={{ width: 90 }}
            >
              搜索
            </Button>
            <Button
              onClick={() => {
                if (clearFilters) clearFilters();
                setSelectedKeys([]);
                setProductSearch('');
                confirm();
              }}
              size="small"
              style={{ width: 90 }}
            >
              重置
            </Button>
          </Space>
        </div>
      ),
      filterIcon: (filtered: boolean) => (
        <SearchOutlined style={{ color: filtered || !!productSearch ? '#1890ff' : undefined }} />
      ),
      onFilter: (value: string | Key | boolean, record: Order): boolean => {
        if (typeof value === 'string') {
          const searchValue = value.toLowerCase();
          return record.products.some(product => 
            product.product_id?.toString().toLowerCase().includes(searchValue) ||
            product.name?.toString().toLowerCase().includes(searchValue)
          ) || false;
        }
        return false;
      },
      filteredValue: productSearch ? [productSearch] : null,
      render: (products: Order['products']) => (
        <div className="space-y-2">
          {products.map((product, idx) => (
            <div key={idx} className="text-sm border-b last:border-b-0 pb-2 last:pb-0">
              <div className="font-medium text-gray-900">{product.name}</div>
              <div className="text-gray-500">
                <span className="mr-2">ID: {product.product_id}</span>{', '}
                <span className="mr-2">{product.size || '无'}</span>{', '}
                <span className="mr-2">{product.color || '无'}</span>{', '}
                <span className="mr-2">{product.quantity}</span>{', '}
                <span>¥{product.price.toFixed(2)}</span>
              </div>
            </div>
          ))}
        </div>
      ),
    },
    {
      title: '订单金额',
      dataIndex: 'total_amount',
      key: 'total_amount',
      render: (text: number, record: Order) => (
        <div>
          <div className="text-sm text-gray-900">¥{text.toFixed(2)}</div>
          <div className="text-sm text-gray-500">{record.products.length} 件商品</div>
        </div>
      ),
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      filterMode: 'menu' as const,
      filters: [
        { text: '未付款', value: 'unpaid' },
        { text: '已付款', value: 'paid' },
        { text: '未采购', value: 'unpurchased' },
        { text: '已采购', value: 'purchased' },
        { text: '未发货', value: 'unshipped' },
        { text: '已发货', value: 'shipped' },
        { text: '退货', value: 'returned' },
        { text: '换货', value: 'exchanged' },
      ],
      filteredValue: statusFilter ? [statusFilter] : null,
      onFilter: (value: string | Key | boolean, record: Order): boolean => {
        return record.status === value;
      },
      render: (text: Order['status'], record: Order) => (
        <select
          value={text}
          onChange={(e) => handleStatusChange(parseInt(record.id), e.target.value)}
          className={`px-2 py-1 text-sm rounded-md border-gray-300 focus:border-indigo-500 focus:ring-indigo-500 ${
            text === 'unpaid'
              ? 'bg-red-100 text-red-800'
              : text === 'paid'
              ? 'bg-green-100 text-green-800'
              : text === 'unpurchased'
              ? 'bg-yellow-100 text-yellow-800'
              : text === 'purchased'
              ? 'bg-blue-100 text-blue-800'
              : text === 'unshipped'
              ? 'bg-purple-100 text-purple-800'
              : text === 'shipped'
              ? 'bg-indigo-100 text-indigo-800'
              : text === 'returned'
              ? 'bg-orange-100 text-orange-800'
              : text === 'exchanged'
              ? 'bg-teal-100 text-teal-800'
              : 'bg-gray-100 text-gray-800'
          }`}
        >
          <option value="unpaid">未付款</option>
          <option value="paid">已付款</option>
          <option value="unpurchased">未采购</option>
          <option value="purchased">已采购</option>
          <option value="unshipped">未发货</option>
          <option value="shipped">已发货</option>
          <option value="returned">退货</option>
          <option value="exchanged">换货</option>
        </select>
      ),
    },
    {
      title: '创建时间',
      dataIndex: 'created_at',
      key: 'created_at',
      filterDropdown: ({ setSelectedKeys, confirm, clearFilters }: any) => (
        <div style={{ padding: 8 }}>
          <DatePicker.RangePicker
            value={dateRange}
            onChange={(dates) => {
              setDateRange(dates);
              if (dates) {
                setSelectedKeys([`${dates[0]?.format('YYYY-MM-DD')}_${dates[1]?.format('YYYY-MM-DD')}`]);
              } else {
                setSelectedKeys([]);
              }
            }}
            format="YYYY-MM-DD"
            style={{ marginBottom: 8, display: 'block' }}
          />
          <Space>
            <Button
              type="primary"
              onClick={() => {
                confirm();
                fetchOrders(1); // 重新加载第一页数据
              }}
              size="small"
              style={{ width: 90 }}
            >
              筛选
            </Button>
            <Button
              onClick={() => {
                if (clearFilters) {
                  clearFilters();
                }
                setDateRange(null);
                setSelectedKeys([]);
                fetchOrders(1); // 重新加载第一页数据
              }}
              size="small"
              style={{ width: 90 }}
            >
              重置
            </Button>
          </Space>
        </div>
      ),
      filterIcon: (filtered: boolean) => (
        <SearchOutlined style={{ color: filtered ? '#1890ff' : undefined }} />
      ),
      render: (text: string) => (
        <div className="text-sm text-gray-500">{new Date(text).toLocaleString('zh-CN')}</div>
      ),
    },
    {
      title: '操作',
      key: 'actions',
      render: (_: any, record: Order) => (
        <Space size="middle">
          <Button 
            type="link" 
            onClick={() => {
              setSelectedOrder(record);
              setIsModalVisible(true);
            }}
          >
            预览
          </Button>
          <Button
            type="link"
            onClick={() => openEditNotesModal(record)}
          >
            编辑备注
          </Button>
          <Popconfirm
            title="确定要删除这个订单吗？"
            description="删除后将无法恢复！"
            onConfirm={() => handleDeleteOrder(parseInt(record.id))}
            okText="确定"
            cancelText="取消"
          >
            <Button type="link" danger>删除</Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  // 生成订单文本
  const generateOrderText = (order: Order) => {
    const lines = [
      `订单编号：${order.id}`,
      `----------------------------------------------------------`,
      `收件人姓名：${order.customer_name} (客户ID: ${order.customer_id})`,
      `联系方式：${order.customer_phone || ''}`,
      `收件地址：${order.shipping_address || ''}`,
      `-----------------------------------------------------------`,
    ];

    // 添加商品信息
    const products = order.products || [];
    products.forEach((product) => {
      lines.push(
        `商品ID：${product.product_id}`,
        `商品名称：${product.name}`,
        `销售属性：${product.color || ''} ${product.size || ''}`,
        `数量：${product.quantity}`,
        `价格：${product.price} 元`,
        ``
      );
    });

    // 添加分隔线和总计
    lines.push(
      `---------------------------------------------`,
      `总计：${order.total_amount} 元`,
      ``,
      `订单状态：${order.status === 'shipped' ? '已发货' : 
                   order.status === 'unshipped' ? '未发货' :
                   order.status === 'purchased' ? '已采购' :
                   order.status === 'unpurchased' ? '未采购' :
                   order.status === 'paid' ? '已付款' :
                   order.status === 'returned' ? '退货' :
                   order.status === 'exchanged' ? '换货' : '未付款'}`,
      `客户备注：${order.customer_notes || ''}`,
      `快递单号：${order.internal_notes|| ''}`
    );

    return lines.join('\n');
  };

  // 复制订单信息
  const copyOrderInfo = (order: Order) => {
    const text = generateOrderText(order);
    navigator.clipboard.writeText(text)
      .then(() => {
        message.success('订单信息已复制到剪贴板');
      })
      .catch(() => {
        message.error('复制失败，请手动复制');
        // 创建一个临时文本区域作为后备方案
        const textarea = document.createElement('textarea');
        textarea.value = text;
        document.body.appendChild(textarea);
        textarea.select();
        try {
          document.execCommand('copy');
          message.success('订单信息已复制到剪贴板');
        } catch (err) {
          message.error('复制失败');
        }
        document.body.removeChild(textarea);
      });
  };

  const renderOrderPreviewModal = () => {
    if (!selectedOrder) return null;

    const getStatusText = (status: Order['status']) => {
      switch (status) {
        case 'unpaid': return '未付款';
        case 'paid': return '已付款';
        case 'unpurchased': return '未采购';
        case 'purchased': return '已采购';
        case 'unshipped': return '未发货';
        case 'shipped': return '已发货';
        case 'returned': return '退货';
        case 'exchanged': return '换货';
        default: return status;
      }
    };

    // 获取商品图片
    const getProductImage = (product: Order['products'][0]) => {
      console.log('[OrderPreview] getProductImage input product:', product);
      if (!product.good_img) {
        console.log('[OrderPreview] product has no good_img field, product_id =', product.product_id);
        return null;
      }
      
      try {
        const imagesRaw = Array.isArray(product.good_img) 
          ? product.good_img 
          : JSON.parse(product.good_img as string);
        console.log('[OrderPreview] parsed imagesRaw from good_img:', imagesRaw);
        
        if (!imagesRaw || imagesRaw.length === 0) {
          console.log('[OrderPreview] imagesRaw is empty for product_id =', product.product_id);
          return null;
        }
        
        // 优先显示尺码图
        const sizeImage = imagesRaw.find((img: any) => 
          typeof img === 'object' && img?.tag === '尺码图'
        );
        
        if (sizeImage && sizeImage.url) {
          const url = `${API_BASE_URL}${sizeImage.url}`;
          console.log('[OrderPreview] use sizeImage url for product_id =', product.product_id, 'url =', url);
          return url;
        }
        
        // 否则显示第一张图片
        const firstImage = typeof imagesRaw[0] === 'string' 
          ? imagesRaw[0] 
          : imagesRaw[0]?.url;
        const finalUrl = firstImage ? `${API_BASE_URL}${firstImage}` : null;
        console.log('[OrderPreview] use first image for product_id =', product.product_id, 'url =', finalUrl);
        
        return finalUrl;
      } catch (e) {
        console.error('Error parsing product image:', e, 'product:', product);
        return null;
      }
    };

    return (
      <Modal
        title={<span style={{ color: '#fff' }}>订单预览</span>}
        open={isModalVisible}
        onCancel={() => setIsModalVisible(false)}
        footer={[
          <Button key="copy" onClick={() => copyOrderInfo(selectedOrder)}>
            复制订单信息
          </Button>,
          <Button key="close" onClick={() => setIsModalVisible(false)}>
            关闭
          </Button>
        ]}
        width={800}
        styles={{
          header: { backgroundColor: '#000', borderBottom: '1px solid #333' },
          body: { backgroundColor: '#000', padding: 0 },
          footer: { backgroundColor: '#000', borderTop: '1px solid #333' }
        }}
      >
        <div style={{ 
          backgroundColor: '#000',
          color: '#fff',
          padding: '24px',
          fontSize: '14px',
          lineHeight: '1.8'
        }}>
          {/* 订单编号 */}
          <div style={{ marginBottom: '20px' }}>
            <div style={{ fontSize: '16px', fontWeight: 'bold' }}>
              订单编号：{selectedOrder.id}
            </div>
            <div style={{ 
              borderBottom: '1px solid #333', 
              margin: '10px 0' 
            }} />
          </div>

          {/* 收件人信息 */}
          <div style={{ marginBottom: '20px' }}>
            <div style={{ marginBottom: '8px' }}>
              收件人姓名：{selectedOrder.customer_name} 
              <span style={{ 
                color: '#ff4d4f',
                marginLeft: '8px'
              }}>
                (客户ID: {selectedOrder.customer_id})
              </span>
            </div>
            <div style={{ marginBottom: '8px' }}>
              联系方式：{selectedOrder.customer_phone || ''}
            </div>
            <div style={{ marginBottom: '8px' }}>
              收件地址：{selectedOrder.shipping_address || ''}
            </div>
            <div style={{ 
              borderBottom: '1px solid #333', 
              margin: '10px 0' 
            }} />
          </div>

          {/* 商品信息 */}
          <div style={{ marginBottom: '20px' }}>
            {selectedOrder.products.map((product, index) => {
              const productImage = getProductImage(product);
              console.log('[OrderPreview] render product in modal:', { product, productImage });
              
              return (
                <div 
                  key={index}
                  style={{ 
                    display: 'flex',
                    gap: '16px',
                    marginBottom: '16px',
                    alignItems: 'flex-start'
                  }}
                >
                  {/* 商品信息文字部分 */}
                  <div style={{ flex: 1 }}>
                    <div style={{ marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span>商品ID：{product.product_id}</span>
                      {productImage && (
                        <img 
                          src={productImage} 
                          alt={product.name}
                          style={{ 
                            width: '40px',
                            height: '40px',
                            objectFit: 'cover',
                            borderRadius: '4px',
                            border: '1px solid #333',
                          }}
                          onError={(e) => {
                            (e.target as HTMLImageElement).style.display = 'none';
                          }}
                        />
                      )}
                    </div>
                    <div style={{ marginBottom: '4px', color: '#1890ff' }}>
                      {product.name}
                    </div>
                    <div style={{ marginBottom: '4px' }}>
                      销售属性：{product.color || ''} {product.size || ''}
                    </div>
                    <div style={{ marginBottom: '4px' }}>
                      数量：{product.quantity}
                    </div>
                    <div>
                      价格：{product.price} 元
                    </div>
                  </div>

                  {/* 商品图片 */}
                  {productImage && (
                    <div style={{ 
                      width: '120px',
                      height: '120px',
                      flexShrink: 0,
                      border: '1px solid #333',
                      borderRadius: '4px',
                      overflow: 'hidden'
                    }}>
                      <img 
                        src={productImage} 
                        alt={product.name}
                        style={{ 
                          width: '100%',
                          height: '100%',
                          objectFit: 'cover'
                        }}
                        onError={(e) => {
                          (e.target as HTMLImageElement).style.display = 'none';
                        }}
                      />
                    </div>
                  )}
                </div>
              );
            })}
            
            <div style={{ 
              borderBottom: '1px solid #333', 
              margin: '10px 0' 
            }} />
          </div>

          {/* 总计和状态 */}
          <div>
            <div style={{ marginBottom: '8px', fontSize: '16px', fontWeight: 'bold' }}>
              总计：{selectedOrder.total_amount} 元
            </div>
            <div style={{ marginTop: '16px' }}>
              <div style={{ marginBottom: '8px' }}>
                订单状态：{getStatusText(selectedOrder.status)}
              </div>
              <div style={{ marginBottom: '8px' }}>
                客户备注：{selectedOrder.customer_notes || ''}
              </div>
              <div>
                快递单号：{selectedOrder.internal_notes || ''}
              </div>
            </div>
          </div>
        </div>
      </Modal>
    );
  };

  // 打开编辑备注 Modal
  function openEditNotesModal(order: Order) {
    setSelectedOrder(order);
    setEditCustomerNotes(order.customer_notes || '');
    setEditInternalNotes(order.internal_notes || '');
    setIsEditNotesVisible(true);
  }

  // 保存备注
  async function handleSaveNotes() {
    if (!selectedOrder) return;
    try {
      await updateOrderNotes(selectedOrder.id, {
        customer_notes: editCustomerNotes,
        internal_notes: editInternalNotes,
      });
      message.success('备注已更新');
      setIsEditNotesVisible(false);
      // 重新加载订单列表以显示最新数据
      fetchOrders(pagination.current);
    } catch (error) {
      message.error((error as Error).message || '更新失败');
    }
  }

  const renderEditNotesModal = () => {
    if (!selectedOrder) return null;
    return (
      <Modal
        title={`编辑备注 - 订单 ${selectedOrder.id}`}
        open={isEditNotesVisible}
        onCancel={() => setIsEditNotesVisible(false)}
        onOk={handleSaveNotes}
      >
        <Form layout="vertical">
          <Form.Item label="客户备注">
            <Input.TextArea
              value={editCustomerNotes}
              onChange={(e) => setEditCustomerNotes(e.target.value)}
              rows={3}
            />
          </Form.Item>
          <Form.Item label="内部备注">
            <Input.TextArea
              value={editInternalNotes}
              onChange={(e) => setEditInternalNotes(e.target.value)}
              rows={3}
            />
          </Form.Item>
        </Form>
      </Modal>
    );
  };

  // 处理导出订单
  const handleExportOrders = async () => {
    if (selectedRowKeys.length === 0) {
      message.warning('请先选择要导出的订单');
      return;
    }

    try {
      // 准备导出数据
      const selectedOrders = displayOrders.filter(order => selectedRowKeys.includes(order.id));
      const exportData = selectedOrders.map(order => {
        const products = order.products || [];
        return products.map(product => ({
          orderNumber: order.id,
          customerName: order.customer_name,
          customerPhone: order.customer_phone || '',
          shippingAddress: order.shipping_address || '',
          notes: order.customer_notes || '',
          productCode: product.product_id,
          productName: product.name,
          attributes: `${product.color || ''}, ${product.size || ''}`.replace(/^, |, $/, '').trim() || '无',
          quantity: product.quantity
        }));
      }).flat(); // 展平数组，因为一个订单可能包含多个产品

      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet('订单数据');
      
      // 定义列
      worksheet.columns = [
        { header: '订单ID', key: 'orderNumber', width: 20 },
        { header: '收件人姓名', key: 'customerName', width: 15 },
        { header: '收件人联系方式', key: 'customerPhone', width: 20 },
        { header: '收件人地址', key: 'shippingAddress', width: 30 },
        { header: '备注', key: 'notes', width: 20 },
        { header: '商品ID', key: 'productCode', width: 15 },
        { header:'商品名称',key:'productName',width:20 },
        { header: '商品属性', key: 'attributes', width: 20 },
        { header: '数量', key: 'quantity', width: 10 }
      ];
      
      // 添加数据
      worksheet.addRows(exportData);
      
      // 设置样式
      worksheet.getRow(1).font = { bold: true };
      worksheet.getRow(1).alignment = { vertical: 'middle', horizontal: 'center' };
      
      // 导出文件
      const fileName = `订单导出_${new Date().toLocaleDateString()}.xlsx`;
      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.click();
      window.URL.revokeObjectURL(url);
      
      message.success('导出成功');
    } catch (error) {
      console.error('导出失败:', error);
      message.error('导出失败');
    }
  };

  // 处理导入订单
  const handleImportOrders = async (file: File) => {
    try {
      const data = await importOrders(file);
      message.success(data.detail || `导入完成：成功 ${data.success_count} 条，失败 ${data.error_count} 条`);
      
      if (data.errors?.length > 0) {
        Modal.warning({
          title: '导入结果',
          width: 600,
          content: (
            <div style={{ maxHeight: '400px', overflow: 'auto' }}>
              <div style={{ marginBottom: '16px' }}>
                <strong>成功导入：</strong> {data.success_count} 条
                <br />
                <strong>导入失败：</strong> {data.error_count} 条
              </div>
              {data.error_count > 0 && (
                <>
                  <div style={{ fontWeight: 'bold', marginBottom: '8px', color: '#ff4d4f' }}>
                    失败详情：
                  </div>
                  <ul style={{ paddingLeft: '20px', margin: 0 }}>
                    {data.errors.map((error: string) => (
                      <li key={error} style={{ marginBottom: '4px', color: '#666' }}>
                        <div style={{ whiteSpace: 'pre-wrap', wordWrap: 'break-word' }}>
                          {error}
                        </div>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          ),
        });
      }
      
      fetchOrders(); // 刷新列表
    } catch (error) {
      console.error('导入失败:', error);
      message.error('导入失败：' + (error as Error).message);
    }
  };

  // 生成采购清单
  const handleGenerateSupply = async () => {
    if (selectedRowKeys.length === 0) {
      message.warning('请先选择要生成采购清单的订单');
      return;
    }
    
    Modal.confirm({
      title: '确认生成采购清单',
      content: `将为选中的 ${selectedRowKeys.length} 个订单生成采购清单，确认继续吗？`,
      okText: '确认生成',
      cancelText: '取消',
      onOk: async () => {
        try {
          setLoading(true);
          const result = await generateSupplyFromOrders(
            selectedRowKeys.map(id => parseInt(id.toString()))
          );
          
          const successMessage = [
            `成功生成采购清单！`,
            `商品: ${result.total_products}`,
            `新建: ${result.created_records}`,
            `更新: ${result.updated_records}`,
            `批次: ${result.created_batches + result.updated_batches}`,
            `明细: ${result.created_items}`
          ].join(' | ');
          
          message.success(successMessage, 5);
          
          // 清除选择
          setSelectedRowKeys([]);
          
          // 提示切换到供应页面
          Modal.info({
            title: '采购清单已生成',
            content: (
              <div>
                <p>供应记录已成功创建，您可以：</p>
                <ul>
                  <li>切换到"供应"标签页查看采购记录</li>
                  <li>在供应页面勾选已到货的商品</li>
                  <li>修改商品的来源类型（采购/直发/库存）</li>
                </ul>
              </div>
            ),
          });
        } catch (error) {
          message.error('生成采购清单失败: ' + (error as Error).message);
        } finally {
          setLoading(false);
        }
      },
    });
  };

  // 初始加载
  useEffect(() => {
    fetchOrders();
  }, []);

  return (
    <div style={{ padding: '24px' }}>
      <h2>订单管理</h2>
      <div style={{ marginBottom: '16px', display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
        <Button type="primary" onClick={() => fetchOrders()}>
          刷新列表
        </Button>
        <Upload
          accept=".xlsx"
          showUploadList={false}
          beforeUpload={(file) => {
            handleImportOrders(file);
            return false;
          }}
        >
          <Button icon={<UploadOutlined />}>导入订单</Button>
        </Upload>
        <Button 
          type="primary" 
          onClick={handleExportOrders}
          disabled={selectedRowKeys.length === 0}
        >
          导出所选订单
        </Button>
        <Button 
          type="primary"
          icon={<FileAddOutlined />}
          onClick={handleGenerateSupply}
          disabled={selectedRowKeys.length === 0}
        >
          生成采购清单 ({selectedRowKeys.length})
        </Button>
        <Button onClick={handleResetAllFilters}>重置筛选</Button>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          <span style={{ color: '#666' }}>批量修改状态：</span>
          <Select
            style={{ width: 120 }}
            placeholder="选择状态"
            value={batchStatusValue || undefined}
            onChange={setBatchStatusValue}
            disabled={selectedRowKeys.length === 0}
          >
            <Select.Option value="unpaid">未付款</Select.Option>
            <Select.Option value="paid">已付款</Select.Option>
            <Select.Option value="unpurchased">未采购</Select.Option>
            <Select.Option value="purchased">已采购</Select.Option>
            <Select.Option value="unshipped">未发货</Select.Option>
            <Select.Option value="shipped">已发货</Select.Option>
            <Select.Option value="returned">退货</Select.Option>
            <Select.Option value="exchanged">换货</Select.Option>
          </Select>
          <Button 
            type="primary"
            onClick={handleBatchStatusChange}
            disabled={selectedRowKeys.length === 0 || !batchStatusValue}
          >
            确认修改
          </Button>
          {selectedRowKeys.length > 0 && (
            <span style={{ color: '#1890ff' }}>
              已选择 {selectedRowKeys.length} 个订单
            </span>
          )}
        </div>
      </div>

      {/* 搜索区域 */}
      <div style={{ marginBottom: '16px', display: 'flex', gap: '16px', alignItems: 'center' }}>
        <Input.Search
          placeholder="搜索订单编号"
          allowClear
          style={{ width: 250 }}
          value={topSearchType === 'orderId' ? topSearchInput : ''}
          onChange={(e) => handleTopSearch(e.target.value, 'orderId')}
          onSearch={(value) => handleTopSearch(value, 'orderId')}
          prefix={<SearchOutlined />}
        />
        <Input.Search
          placeholder="搜索商品ID或名称"
          allowClear
          style={{ width: 250 }}
          value={topSearchType === 'product' ? topSearchInput : ''}
          onChange={(e) => handleTopSearch(e.target.value, 'product')}
          onSearch={(value) => handleTopSearch(value, 'product')}
          prefix={<SearchOutlined />}
        />
        {topSearchInput && topSearchType && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ color: '#666' }}>
              {topSearchType === 'orderId' ? '订单编号' : '商品信息'}搜索: "{topSearchInput}"
            </span>
            <Button onClick={() => clearTopSearch()}>清除搜索</Button>
          </div>
        )}
      </div>

      <Table
        columns={columns}
        dataSource={displayOrders}
        rowKey="id"
        loading={loading}
        rowSelection={{
          selectedRowKeys,
          onChange: (newSelectedRowKeys) => {
            setSelectedRowKeys(newSelectedRowKeys);
          }
        }}
        pagination={{
          current: pagination.current,
          pageSize: pagination.pageSize,
          total: pagination.total,
          showSizeChanger: true,
          pageSizeOptions: ['10', '20', '50', '100'],
          showQuickJumper: true,
          showTotal: (total, range) => `第 ${range[0]}-${range[1]} 条 / 共 ${total} 条`,
        }}
        onChange={handleTableChange}
      />
      {renderOrderPreviewModal()}
      {renderEditNotesModal()}
    </div>
  );
};

export default OrderManagement;
