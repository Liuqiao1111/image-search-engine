import { API_BASE_URL } from './api';

// 获取认证头
const getAuthHeaders = (): Record<string, string> => {
  const token = localStorage.getItem('access_token');
  const headers: Record<string, string> = {
    'Content-Type': 'application/json'
  };
  
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  
  return headers;
};

// ================= 订单管理API =================

export interface OrderParams {
  page?: number;
  per_page?: number;
  sort?: string;
  order?: 'asc' | 'desc';
  customer_id?: number | string;
  status?: string;
  search?: string;
  start_date?: string; // YYYY-MM-DD
  end_date?: string;   // YYYY-MM-DD
}

// 获取订单列表
export const getOrders = async (params: OrderParams = {}): Promise<any> => {
  const queryParams = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      queryParams.append(key, String(value));
    }
  });
  
  const response = await fetch(`${API_BASE_URL}/api/orders?${queryParams.toString()}`, {
    method: 'GET',
    headers: getAuthHeaders()
  });
  
  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || '获取订单列表失败');
  }
  
  return response.json();
};

// 删除订单
export const deleteOrder = async (orderId: number | string): Promise<any> => {
  const response = await fetch(`${API_BASE_URL}/api/orders/${orderId}`, {
    method: 'DELETE',
    headers: getAuthHeaders()
  });
  
  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || '删除订单失败');
  }
  
  return response.json();
};

// 更新订单状态
export const updateOrderStatus = async (orderId: number | string, status: string): Promise<any> => {
  const response = await fetch(`${API_BASE_URL}/api/orders/${orderId}/status`, {
    method: 'PUT',
    headers: getAuthHeaders(),
    body: JSON.stringify({ status })
  });
  
  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || '更新订单状态失败');
  }
  
  return response.json();
};

// 导入订单
export const importOrders = async (file: File): Promise<any> => {
  const formData = new FormData();
  formData.append('file', file);
  
  const token = localStorage.getItem('access_token');
  const headers: Record<string, string> = {};
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  
  const response = await fetch(`${API_BASE_URL}/api/orders/import`, {
    method: 'POST',
    headers,
    body: formData
  });
  
  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || '导入订单失败');
  }
  
  return response.json();
};

// ================= 客户管理API =================

export interface CustomerParams {
  order?: 'asc' | 'desc';
  search?: string;
}

// 获取客户列表
export const getCustomers = async (params: CustomerParams = {}): Promise<any> => {
  const queryParams = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      queryParams.append(key, String(value));
    }
  });
  
  const response = await fetch(`${API_BASE_URL}/api/customers?${queryParams.toString()}`, {
    method: 'GET',
    headers: getAuthHeaders()
  });
  
  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || '获取客户列表失败');
  }
  
  return response.json();
};

// ================= 用户密码修改API =================

// 修改密码
export const changePassword = async (oldPassword: string, newPassword: string): Promise<any> => {
  const response = await fetch(`${API_BASE_URL}/api/auth/change-password`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify({
      old_password: oldPassword,
      new_password: newPassword
    })
  });
  
  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error || '修改密码失败');
  }
  
  return response.json();
};
