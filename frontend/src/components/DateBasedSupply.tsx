import React, { useState, useEffect } from 'react';
import { Table, Checkbox, message, Button, Select, Image, DatePicker } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import dayjs, { Dayjs } from 'dayjs';
import { getSupplyRecords, updateItemArrival, updateItemSourceType, SupplyRecord, SupplyBatch, SupplyItem, API_BASE_URL } from '../services/api';

// 按日期分组后的商品数据结构
interface DateGroupedProduct {
  id: string; // product_id
  product_id: string;
  product_name: string;
  product_number?: string;
  good_img?: any[];
  factory_name?: string;
  items: SupplyItem[]; // 原始items数组
  colorSizeGroups: {
    colorSize: string;
    color: string;
    size: string;
    quantity: number;
    items: SupplyItem[];
    arrivedCount: number;
    totalCount: number;
    source_type: string;
  }[];
  totalQuantity: number;
  arrivedQuantity: number;
  batchId: number; // 用于更新API
  recordId: number; // 用于更新API
}

const DateBasedSupply: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [records, setRecords] = useState<SupplyRecord[]>([]);
  const [selectedDate, setSelectedDate] = useState<Dayjs | null>(null);
  const [availableDates, setAvailableDates] = useState<string[]>([]);
  const [displayData, setDisplayData] = useState<DateGroupedProduct[]>([]);

  // 加载供应记录
  const loadSupplyRecords = async () => {
    setLoading(true);
    try {
      const data = await getSupplyRecords();
      setRecords(data);

      // 提取所有可用日期
      const dates = new Set<string>();
      data.forEach(record => {
        record.batches?.forEach(batch => {
          if (batch.batch_date) {
            dates.add(batch.batch_date);
          }
        });
      });

      const sortedDates = Array.from(dates).sort((a, b) =>
        new Date(b).getTime() - new Date(a).getTime()
      );

      setAvailableDates(sortedDates);

      // 默认选择最近的日期
      if (sortedDates.length > 0 && !selectedDate) {
        setSelectedDate(dayjs(sortedDates[0]));
      }
    } catch (error) {
      message.error('加载供应记录失败: ' + (error as Error).message);
    } finally {
      setLoading(false);
    }
  };

  // 当选择日期变化时，重新组织数据
  useEffect(() => {
    if (!selectedDate || records.length === 0) {
      setDisplayData([]);
      return;
    }

    const dateStr = selectedDate.format('YYYY-MM-DD');
    const productsMap = new Map<string, DateGroupedProduct>();

    records.forEach(record => {
      record.batches?.forEach(batch => {
        if (batch.batch_date === dateStr && batch.items && batch.items.length > 0) {
          const productId = record.product_id;

          if (!productsMap.has(productId)) {
            productsMap.set(productId, {
              id: productId,
              product_id: productId,
              product_name: record.product_info?.name || '',
              product_number: record.product_info?.product_number,
              good_img: record.product_info?.good_img,
              factory_name: record.product_info?.factory_name,
              items: [],
              colorSizeGroups: [],
              totalQuantity: 0,
              arrivedQuantity: 0,
              batchId: batch.id,
              recordId: record.id,
            });
          }

          const product = productsMap.get(productId)!;
          product.items.push(...batch.items);
        }
      });
    });

    // 对每个产品按颜色尺码分组
    const groupedProducts: DateGroupedProduct[] = [];
    productsMap.forEach(product => {
      const colorSizeMap = new Map<string, SupplyItem[]>();

      product.items.forEach(item => {
        const key = `${item.color}-${item.size}`;
        if (!colorSizeMap.has(key)) {
          colorSizeMap.set(key, []);
        }
        colorSizeMap.get(key)!.push(item);
      });

      // 转换为颜色尺码分组
      const colorSizeGroups = Array.from(colorSizeMap.entries()).map(([key, items]) => {
        const [color, size] = key.split('-');
        return {
          colorSize: `${color}${size}`,
          color,
          size,
          quantity: items.reduce((sum, item) => sum + item.quantity, 0),
          items,
          arrivedCount: items.filter(item => item.is_arrived).length,
          totalCount: items.length,
          source_type: items[0].source_type,
        };
      });

      product.colorSizeGroups = colorSizeGroups;
      product.totalQuantity = product.items.reduce((sum, item) => sum + item.quantity, 0);
      product.arrivedQuantity = product.items.filter(item => item.is_arrived).length;

      groupedProducts.push(product);
    });

    setDisplayData(groupedProducts);
  }, [selectedDate, records]);

  useEffect(() => {
    loadSupplyRecords();
  }, []);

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

  // 表格列定义
  const columns: ColumnsType<DateGroupedProduct> = [
    {
      title: '商品图片',
      key: 'good_img',
      width: 100,
      render: (record: DateGroupedProduct) => {
        const goodImg = record.good_img;
        if (!goodImg || goodImg.length === 0) {
          return <span>无图片</span>;
        }

        // 优先显示尺码图
        let firstPath = '';
        if (goodImg.length > 0) {
          const sizeImage = goodImg.find((img: any) =>
            typeof img === 'object' && img?.tag === '尺码图'
          );

          if (sizeImage && sizeImage.url) {
            firstPath = sizeImage.url;
          } else {
            if (typeof goodImg[0] === 'string') firstPath = goodImg[0];
            else if (goodImg[0]?.url) firstPath = goodImg[0].url;
          }
        }

        const thumbnailUrl = firstPath ? `${API_BASE_URL}${firstPath}` : '';

        return thumbnailUrl ? (
          <Image
            src={thumbnailUrl}
            alt="商品图片"
            width={60}
            height={60}
            style={{ objectFit: 'cover' }}
          />
        ) : (
          <span>无图片</span>
        );
      },
    },
    {
      title: '货ID',
      dataIndex: 'product_id',
      key: 'product_id',
      width: 120,
    },
    {
      title: '货名',
      dataIndex: 'product_name',
      key: 'product_name',
      width: 200,
    },
    {
      title: '货号',
      dataIndex: 'product_number',
      key: 'product_number',
      width: 100,
      render: (value: string) => value || '-',
    },
    {
      title: '颜色尺码',
      key: 'colorSize',
      width: 200,
      render: (record: DateGroupedProduct) => {
        const colorSizes = record.colorSizeGroups.map(g => g.colorSize).join(', ');
        return colorSizes || '-';
      },
    },
    {
      title: '数量',
      dataIndex: 'totalQuantity',
      key: 'totalQuantity',
      width: 80,
      align: 'center',
    },
    {
      title: '厂家',
      dataIndex: 'factory_name',
      key: 'factory_name',
      width: 150,
      render: (value: string) => value || '-',
    },
    {
      title: '来源',
      key: 'source_type',
      width: 130,
      align: 'center',
      render: (record: DateGroupedProduct) => {
        // 使用第一个颜色尺码组的来源类型
        const firstGroup = record.colorSizeGroups[0];
        if (!firstGroup) return '-';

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
            value={firstGroup.source_type}
            className={`source-type-${firstGroup.source_type}`}
            style={{ width: 120 }}
            onChange={async (value) => {
              // 更新所有items的来源类型
              for (const item of record.items) {
                await handleSourceTypeChange(item, value as 'purchase' | 'direct' | 'stock', record.batchId, record.recordId);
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
      title: '已到货',
      key: 'is_arrived',
      width: 120,
      align: 'center',
      render: (record: DateGroupedProduct) => {
        const arrivedCount = record.arrivedQuantity;
        const totalCount = record.items.length;
        const allArrived = arrivedCount === totalCount;

        return (
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', justifyContent: 'center' }}>
            <Checkbox
              checked={allArrived}
              indeterminate={arrivedCount > 0 && !allArrived}
              onChange={async (e) => {
                // 批量更新所有items
                const checked = e.target.checked;
                for (const item of record.items) {
                  if (item.is_arrived !== checked) {
                    await handleCheckboxChange(item, checked, record.batchId, record.recordId);
                  }
                }
              }}
            />
            <span style={{ color: allArrived ? 'green' : arrivedCount > 0 ? 'orange' : 'inherit' }}>
              {arrivedCount}/{totalCount}
            </span>
          </div>
        );
      },
    },
  ];

  return (
    <div className="date-based-supply">
      <style>{`
        .date-based-supply .ant-table {
          background-color: #e8f5e9;
        }
        .date-based-supply .ant-table-thead > tr > th {
          background-color: #c8e6c9 !important;
        }
        .date-based-supply .ant-table-tbody > tr {
          background-color: #e8f5e9;
        }
        .date-based-supply .ant-table-tbody > tr:hover > td {
          background-color: #dcedc8 !important;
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
      `}</style>

      <div style={{ marginBottom: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', gap: '16px', alignItems: 'center' }}>
          <span>选择日期:</span>
          <DatePicker
            value={selectedDate}
            onChange={setSelectedDate}
            format="YYYY-MM-DD"
            style={{ width: 200 }}
            disabledDate={(current) => {
              if (!current) return true;
              const dateStr = current.format('YYYY-MM-DD');
              return !availableDates.includes(dateStr);
            }}
          />
          {selectedDate && (
            <span style={{ color: '#666' }}>
              找到 {displayData.length} 个商品
            </span>
          )}
        </div>
        <Button type="primary" onClick={loadSupplyRecords} loading={loading}>
          刷新
        </Button>
      </div>

      <Table
        columns={columns}
        dataSource={displayData}
        rowKey="id"
        loading={loading}
        pagination={false}
      />
    </div>
  );
};

export default DateBasedSupply;
