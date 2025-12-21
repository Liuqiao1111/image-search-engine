import React, { useState, useEffect } from 'react';
import { Table, message, Button, Select, Image, Input, InputNumber } from 'antd';
import { SearchOutlined } from '@ant-design/icons';
import type { ColumnsType } from 'antd/es/table';
import { getSupplyRecords, updateItemArrival, updateItemSourceType, SupplyRecord, SupplyBatch, SupplyItem, API_BASE_URL } from '../services/api';

const SupplyManagement: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [records, setRecords] = useState<SupplyRecord[]>([]);
  const [filteredRecords, setFilteredRecords] = useState<SupplyRecord[]>([]);
  const [productIdSearch, setProductIdSearch] = useState('');
  const [activeRecordId, setActiveRecordId] = useState<number | null>(null);

  // 加载供应记录
  const loadSupplyRecords = async () => {
    setLoading(true);
    try {
      const data = await getSupplyRecords();
      setRecords(data);
      setFilteredRecords(data);
    } catch (error) {
      message.error('加载供应记录失败: ' + (error as Error).message);
    } finally {
      setLoading(false);
    }
  };

  // 处理商品ID/名称搜索（支持模糊搜索）
  const handleProductIdSearch = (value: string) => {
    setProductIdSearch(value);

    if (!value.trim()) {
      // 如果搜索框为空，显示所有记录
      setFilteredRecords(records);
    } else {
      const searchTerm = value.trim().toLowerCase();
      // 同时搜索商品ID和商品名称
      const filtered = records.filter(record => {
        const productId = record.product_id?.toLowerCase() || '';
        const productName = record.product_info?.name?.toLowerCase() || '';

        // 支持模糊匹配
        return productId.includes(searchTerm) || productName.includes(searchTerm);
      });
      setFilteredRecords(filtered);
    }
  };

  // 清除搜索
  const clearSearch = () => {
    setProductIdSearch('');
    setFilteredRecords(records);
  };

  useEffect(() => {
    loadSupplyRecords();
  }, []);

  // 当records更新时，重新应用过滤
  useEffect(() => {
    if (productIdSearch.trim()) {
      handleProductIdSearch(productIdSearch);
    } else {
      setFilteredRecords(records);
    }
  }, [records]);

  // 当过滤后的记录变化时，确保当前展开的一级菜单仍然存在
  useEffect(() => {
    if (activeRecordId !== null) {
      const exists = filteredRecords.some(record => record.id === activeRecordId);
      if (!exists) {
        setActiveRecordId(null);
      }
    }
  }, [filteredRecords, activeRecordId]);

  // 处理 checkbox 变更
  const handleCheckboxChange = async (item: SupplyItem, checked: boolean, batchId: number, recordId: number) => {
    try {
      const result = await updateItemArrival(item.id, checked);
      message.success('到货状态更新成功');

      // 更新本地状态
      setRecords(prevRecords =>
        prevRecords.map(record => {
          if (record.id === recordId) {
            return {
              ...record,
              total_arrived_quantity: result.data.record.total_arrived_quantity,
              batches: record.batches?.map(batch => {
                if (batch.id === batchId) {
                  return {
                    ...batch,
                    arrived_quantity: result.data.batch.arrived_quantity,
                    items: batch.items?.map(i =>
                      i.id === item.id ? { ...i, is_arrived: checked } : i
                    )
                  };
                }
                return batch;
              })
            };
          }
          return record;
        })
      );
    } catch (error) {
      message.error('更新失败: ' + (error as Error).message);
    }
  };

  // 处理来源类型变更
  const handleSourceTypeChange = async (item: SupplyItem, sourceType: 'purchase' | 'direct' | 'stock', batchId: number, recordId: number) => {
    try {
      await updateItemSourceType(item.id, sourceType);
      message.success('来源类型更新成功');

      // 更新本地状态
      setRecords(prevRecords =>
        prevRecords.map(record => {
          if (record.id === recordId) {
            return {
              ...record,
              batches: record.batches?.map(batch => {
                if (batch.id === batchId) {
                  return {
                    ...batch,
                    items: batch.items?.map(i =>
                      i.id === item.id ? { ...i, source_type: sourceType } : i
                    )
                  };
                }
                return batch;
              })
            };
          }
          return record;
        })
      );
    } catch (error) {
      message.error('更新来源类型失败: ' + (error as Error).message);
    }
  };

  // 合并相同颜色尺码的订单项
  const groupItemsByColorSize = (items: SupplyItem[]) => {
    const grouped = new Map<string, SupplyItem[]>();

    items.forEach(item => {
      const key = `${item.color}-${item.size}`;
      if (!grouped.has(key)) {
        grouped.set(key, []);
      }
      grouped.get(key)!.push(item);
    });

    // 转换为合并后的格式
    return Array.from(grouped.values()).map(groupItems => {
      const firstItem = groupItems[0];
      return {
        id: groupItems.map(i => i.id).join(','), // 合并所有ID用于key
        order_ids: groupItems.map(i => i.order_id), // 订单号数组
        color: firstItem.color,
        size: firstItem.size,
        colorSize: `${firstItem.color}${firstItem.size}`, // 合并后的颜色尺码
        quantity: groupItems.reduce((sum, i) => sum + i.quantity, 0), // 总数量
        source_type: firstItem.source_type, // 使用第一个的来源
        items: groupItems, // 保留原始items数组用于操作
        arrivedCount: groupItems.filter(i => i.is_arrived).length, // 已到货数量
        totalCount: groupItems.length, // 总订单数
      };
    });
  };

  const handleArrivedCountChange = async (
    groupedItem: any,
    newCount: number,
    batchId: number,
    recordId: number
  ) => {
    const totalCount = groupedItem.totalCount as number;
    const safeTarget = Math.max(0, Math.min(totalCount, Math.floor(Number.isFinite(newCount) ? newCount : 0)));

    const currentArrivedItems = groupedItem.items.filter((i: SupplyItem) => i.is_arrived);
    const currentArrivedCount = currentArrivedItems.length;

    if (safeTarget === currentArrivedCount) {
      return;
    }

    if (safeTarget > currentArrivedCount) {
      const needToMark = safeTarget - currentArrivedCount;
      const notArrivedItems = groupedItem.items.filter((i: SupplyItem) => !i.is_arrived);
      const itemsToUpdate = notArrivedItems.slice(0, needToMark);

      for (const item of itemsToUpdate) {
        await handleCheckboxChange(item, true, batchId, recordId);
      }
    } else {
      const needToUnmark = currentArrivedCount - safeTarget;
      const itemsToUpdate = currentArrivedItems.slice(0, needToUnmark);

      for (const item of itemsToUpdate) {
        await handleCheckboxChange(item, false, batchId, recordId);
      }
    }
  };

  // 三级表格：订单明细项（需要在渲染时动态绑定 batchId 和 recordId）
  const getItemsColumns = (batchId: number, recordId: number): ColumnsType<any> => [
    {
      title: '订单编号',
      dataIndex: 'order_ids',
      key: 'order_ids',
      width: 150,
      align: 'left',
      render: (orderIds: (string | number)[]) => orderIds.join(', '),
      sorter: (a: any, b: any) => {
        const aId = typeof a.order_ids[0] === 'string' ? parseInt(a.order_ids[0]) : a.order_ids[0];
        const bId = typeof b.order_ids[0] === 'string' ? parseInt(b.order_ids[0]) : b.order_ids[0];
        return aId - bId;
      },
      defaultSortOrder: 'descend' as const,
    },
    {
      title: '颜色尺码',
      dataIndex: 'colorSize',
      key: 'colorSize',
      width: 120,
      align: 'left',
    },
    {
      title: '数量',
      dataIndex: 'quantity',
      key: 'quantity',
      width: 80,
      align: 'center',
    },
    {
      title: '来源',
      dataIndex: 'source_type',
      key: 'source_type',
      width: 130,
      align: 'center',
      render: (sourceType: string, groupedItem: any) => {
        const getSourceTypeStyle = (type: string) => {
          switch (type) {
            case 'purchase':
              return { backgroundColor: '#d9f7be', borderColor: '#52c41a' }; // 绿色
            case 'direct':
              return { backgroundColor: '#e6f7ff', borderColor: '#1890ff' }; // 蓝色
            case 'stock':
              return { backgroundColor: '#fff1b8', borderColor: '#faad14' }; // 黄色
            default:
              return {};
          }
        };

        return (
          <Select
            value={sourceType}
            className={`source-type-${sourceType}`}
            style={{ width: 120 }}
            onChange={async (value) => {
              // 更新所有相同颜色尺码的items
              for (const item of groupedItem.items) {
                await handleSourceTypeChange(item, value as 'purchase' | 'direct' | 'stock', batchId, recordId);
              }
            }}
            optionRender={(option) => (
              <div style={{
                padding: '4px 8px',
                borderRadius: '4px',
                ...getSourceTypeStyle(option.value as string)
              }}>
                {option.label}
              </div>
            )}
            options={[
              { value: 'purchase', label: '采购' },
              { value: 'direct', label: '直发' },
              { value: 'stock', label: '库存' },
            ]}
          />
        );
      },
    },
    {
      title: '到货数量',
      key: 'arrived_quantity',
      width: 180,
      align: 'right',
      render: (_: any, groupedItem: any) => {
        const arrivedCount = groupedItem.arrivedCount as number;
        const totalCount = groupedItem.totalCount as number;
        const allArrived = arrivedCount === totalCount;

        return (
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', justifyContent: 'flex-end' }}>
            <InputNumber
              size="small"
              min={0}
              max={totalCount}
              value={arrivedCount}
              onChange={(value) => {
                if (typeof value === 'number') {
                  handleArrivedCountChange(groupedItem, value, batchId, recordId);
                }
              }}
            />
            <span style={{ color: allArrived ? 'green' : arrivedCount > 0 ? 'orange' : 'inherit' }}>
              / {totalCount}
            </span>
          </div>
        );
      },
    },
  ];

  // 二级表格：批次列表
  const batchesColumns: ColumnsType<SupplyBatch> = [
    {
      title: '日期',
      dataIndex: 'batch_date',
      key: 'batch_date',
      width: 150,
      align: 'left',
      render: (date: string) => date ? new Date(date).toLocaleDateString('zh-CN') : '-',
      sorter: (a: SupplyBatch, b: SupplyBatch) => {
        const aDate = a.batch_date ? new Date(a.batch_date).getTime() : 0;
        const bDate = b.batch_date ? new Date(b.batch_date).getTime() : 0;
        return aDate - bDate;
      },
      defaultSortOrder: 'descend' as const,
    },
    {
      title: '需要采购数量',
      dataIndex: 'required_quantity',
      key: 'required_quantity',
      width: 150,
      align: 'center',
    },
    {
      title: '到货数量',
      dataIndex: 'arrived_quantity',
      key: 'arrived_quantity',
      width: 150,
      align: 'right',
      render: (arrived: number, record: SupplyBatch) => (
        <span style={{ color: arrived === record.required_quantity ? 'green' : 'inherit' }}>
          {arrived} / {record.required_quantity}
        </span>
      ),
    },
  ];

  // 一级表格：供应记录
  const recordsColumns: ColumnsType<SupplyRecord> = [
    {
      title: '商品ID(商品名称)',
      dataIndex: 'product_id',
      key: 'product_id',
      width: 250,
      render: (productId: string, record: SupplyRecord) => {
        const productName = record.product_info?.name || '';
        return productName ? `${productId} (${productName})` : productId;
      },
    },
    {
      title: '商品图片',
      key: 'good_img',
      width: 120,
      render: (record: SupplyRecord) => {
        const goodImg = record.product_info?.good_img;
        if (!goodImg || goodImg.length === 0) {
          return <span>无图片</span>;
        }

        // Handle both old format (array of strings) and new format (array of objects)
        let firstPath = '';
        if (goodImg.length > 0) {
          // First try to find an image with tag '尺码图'
          const sizeImage = goodImg.find((img: any) =>
            typeof img === 'object' && img?.tag === '尺码图'
          );

          if (sizeImage && sizeImage.url) {
            firstPath = sizeImage.url;
          } else {
            // Fallback to first image
            if (typeof goodImg[0] === 'string') firstPath = goodImg[0];
            else if (goodImg[0]?.url) firstPath = goodImg[0].url;
          }
        }

        const thumbnailUrl = firstPath ? `${API_BASE_URL}${firstPath}` : '';

        return thumbnailUrl ? (
          <Image
            src={thumbnailUrl}
            alt="商品图片"
            width={80}
            height={80}
            style={{ objectFit: 'cover' }}
          />
        ) : (
          <span>无图片</span>
        );
      },
    },
    {
      title: '工厂名称',
      key: 'factory_name',
      width: 200,
      render: (record: SupplyRecord) => {
        return record.product_info?.factory_name || '-';
      },
    },
    {
      title: '到货数量',
      dataIndex: 'total_arrived_quantity',
      key: 'total_arrived_quantity',
      width: 150,
      render: (arrived: number, record: SupplyRecord) => (
        <span style={{ color: arrived === record.total_purchased_quantity ? 'green' : 'inherit' }}>
          {arrived} / {record.total_purchased_quantity}
        </span>
      ),
    },
  ];

  const displayedRecords = activeRecordId
    ? filteredRecords.filter(record => record.id === activeRecordId)
    : filteredRecords;

  return (
    <div className="supply-management">
      <style>{`
        .supply-batch-row {
          background-color: #fafafa !important;
        }
        .supply-batch-row:hover {
          background-color: #f0f0f0 !important;
        }
        .supply-batch-row .ant-table-cell {
          background-color: transparent !important;
        }
        .supply-item-row {
          background-color: #fff7e6 !important; /* 三级行使用更暖的浅色背景 */
        }
        .supply-item-row:hover {
          background-color: #ffe7ba !important;
        }
        .supply-item-row .ant-table-cell {
          background-color: transparent !important;
        }
        .supply-management .ant-table-expanded-row > .ant-table-cell {
          padding: 0 !important;
        }
        /* 来源类型选择器颜色 */
        .source-type-purchase .ant-select-selector {
          background-color: #d9f7be !important;
          border-color: #52c41a !important;
        }
        .source-type-direct .ant-select-selector {
          background-color: #e6f7ff !important;
          border-color: #1890ff !important;
        }
        .source-type-stock .ant-select-selector {
          background-color: #fff1b8 !important;
          border-color: #faad14 !important;
        }
        .supply-management__nested {
          padding: 12px 16px 8px 24px; /* 所有嵌套整体右缩进一点 */
        }
        .supply-management__nested--level2 {
          border-top: 1px solid #f0f0f0;
          border-left: 3px solid #d9d9d9; /* 二级左侧灰色色条 */
          background-color: #fafafa; /* 二级整体浅灰背景 */
        }
        .supply-management__nested--level3 {
          margin-top: 4px;
          margin-left: 16px; /* 三级再向右缩进一层 */
          border-top: 1px dashed #ffa940; /* 三级用虚线强调 */
          border-left: 3px solid #ffa940; /* 三级左侧使用橙色色条，更醒目 */
          background-color: #fff7e6; /* 三级整体背景和行背景统一为暖色 */
        }
      `}</style>
      <div style={{ marginBottom: '16px', display: 'flex', justifyContent: 'flex-end', alignItems: 'center' }}>
        <Button type="primary" onClick={loadSupplyRecords} loading={loading}>
          刷新
        </Button>
      </div>

      {/* 搜索栏 */}
      <div style={{ marginBottom: '16px', display: 'flex', gap: '16px', alignItems: 'center' }}>
        <Input.Search
          placeholder="搜索商品ID或商品名称"
          allowClear
          style={{ width: 300 }}
          value={productIdSearch}
          onChange={(e) => handleProductIdSearch(e.target.value)}
          onSearch={(value) => handleProductIdSearch(value)}
          prefix={<SearchOutlined />}
        />
        {productIdSearch && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ color: '#666' }}>
              搜索: "{productIdSearch}" - 找到 {filteredRecords.length} 条记录
            </span>
            <Button onClick={clearSearch}>清除搜索</Button>
          </div>
        )}
      </div>

      <Table
        columns={recordsColumns}
        dataSource={displayedRecords}
        rowKey="id"
        loading={loading}
        pagination={false}
        expandable={{
          expandedRowKeys: activeRecordId ? [activeRecordId] : [],
          onExpand: (expanded, record: SupplyRecord) => {
            if (expanded) {
              setActiveRecordId(record.id);
            } else {
              setActiveRecordId(null);
            }
          },
          expandedRowRender: (record: SupplyRecord) => (
            <div className="supply-management__nested supply-management__nested--level2">
              <Table
                columns={batchesColumns}
                dataSource={record.batches || []}
                rowKey="id"
                pagination={false}
                rowClassName={() => 'supply-batch-row'}
                expandable={{
                  expandedRowRender: (batch: SupplyBatch) => {
                    // 对items进行分组处理
                    const groupedItems = groupItemsByColorSize(batch.items || []);
                    return (
                      <div className="supply-management__nested supply-management__nested--level3">
                        <Table
                          columns={getItemsColumns(batch.id, record.id)}
                          dataSource={groupedItems}
                          rowKey="id"
                          pagination={false}
                          rowClassName={() => 'supply-item-row'}
                        />
                      </div>
                    );
                  },
                }}
              />
            </div>
          ),
        }}
      />
    </div>
  );
};

export default SupplyManagement;
