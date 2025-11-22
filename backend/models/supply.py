from sqlalchemy import Column, Integer, String, DateTime, Boolean, ForeignKey, Date
from sqlalchemy.orm import relationship
from models import db
from datetime import datetime
import json


class SupplyRecord(db.Model):
    """供应记录表（一级：商品采购记录）"""
    __tablename__ = 'supply_records'
    
    id = Column(Integer, primary_key=True)
    product_id = Column(String(100), nullable=False)
    total_purchased_quantity = Column(Integer, default=0)  # 总采购数量
    total_arrived_quantity = Column(Integer, default=0)    # 总到货数量
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    
    # 关系：一对多批次
    batches = relationship('SupplyBatch', back_populates='supply_record', cascade='all, delete-orphan')
    
    def to_dict(self):
        """转换为字典"""
        # 查询关联的产品信息
        from models.product import Product
        product = Product.query.filter_by(id=self.product_id).first()
        
        product_info = {}
        if product:
            # 解析商品图片
            good_img_list = []
            if product.good_img:
                try:
                    good_img_list = json.loads(product.good_img)
                except:
                    pass
            
            product_info = {
                'name': product.name,
                'good_img': good_img_list,
                'factory_name': product.factory_name
            }
        
        return {
            'id': self.id,
            'product_id': self.product_id,
            'total_purchased_quantity': self.total_purchased_quantity,
            'total_arrived_quantity': self.total_arrived_quantity,
            'created_at': self.created_at.isoformat() if self.created_at else None,
            'updated_at': self.updated_at.isoformat() if self.updated_at else None,
            'batches': [batch.to_dict() for batch in self.batches] if self.batches else [],
            'product_info': product_info
        }


class SupplyBatch(db.Model):
    """供应批次表（二级：按日期的批次记录）"""
    __tablename__ = 'supply_batches'
    
    id = Column(Integer, primary_key=True)
    supply_record_id = Column(Integer, ForeignKey('supply_records.id', ondelete='CASCADE'), nullable=False)
    batch_date = Column(Date, nullable=False)              # 日期（如 8/1）
    required_quantity = Column(Integer, default=0)         # 需要采购数量
    arrived_quantity = Column(Integer, default=0)          # 到货数量（采购+直发+库存）
    
    # 关系
    supply_record = relationship('SupplyRecord', back_populates='batches')
    items = relationship('SupplyItem', back_populates='supply_batch', cascade='all, delete-orphan')
    
    def to_dict(self):
        """转换为字典"""
        return {
            'id': self.id,
            'supply_record_id': self.supply_record_id,
            'batch_date': self.batch_date.isoformat() if self.batch_date else None,
            'required_quantity': self.required_quantity,
            'arrived_quantity': self.arrived_quantity,
            'items': [item.to_dict() for item in self.items] if self.items else []
        }


class SupplyItem(db.Model):
    """供应明细项表（三级：订单明细项）"""
    __tablename__ = 'supply_items'
    
    id = Column(Integer, primary_key=True)
    supply_batch_id = Column(Integer, ForeignKey('supply_batches.id', ondelete='CASCADE'), nullable=False)
    order_id = Column(String(100))                         # 订单ID
    color = Column(String(50))                             # 颜色
    size = Column(String(50))                              # 尺码
    quantity = Column(Integer, default=1)                  # 数量
    source_type = Column(String(20), default='purchase')   # 来源类型：purchase/direct/stock
    is_arrived = Column(Boolean, default=False)            # 是否已到货（checkbox状态）
    
    # 关系
    supply_batch = relationship('SupplyBatch', back_populates='items')
    
    def to_dict(self):
        """转换为字典"""
        return {
            'id': self.id,
            'supply_batch_id': self.supply_batch_id,
            'order_id': self.order_id,
            'color': self.color,
            'size': self.size,
            'quantity': self.quantity,
            'source_type': self.source_type,
            'is_arrived': self.is_arrived
        }

