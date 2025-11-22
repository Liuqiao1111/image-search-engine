from flask import Blueprint, request, jsonify
from models import db, SupplyRecord, SupplyBatch, SupplyItem, Order
from datetime import datetime
from flask_cors import cross_origin
import json

supply_bp = Blueprint('supply', __name__, url_prefix='/api/supply')


@supply_bp.route('', methods=['GET'])
@cross_origin()
def get_supply_records():
    """获取所有供应记录（一级列表）"""
    try:
        records = SupplyRecord.query.order_by(SupplyRecord.created_at.desc()).all()
        return jsonify({
            'success': True,
            'data': [record.to_dict() for record in records]
        })
    except Exception as e:
        return jsonify({'success': False, 'message': str(e)}), 500


@supply_bp.route('/<int:record_id>/batches', methods=['GET'])
@cross_origin()
def get_supply_batches(record_id):
    """获取特定商品的批次列表（二级列表）"""
    try:
        record = SupplyRecord.query.get(record_id)
        if not record:
            return jsonify({'success': False, 'message': '供应记录不存在'}), 404
        
        batches = SupplyBatch.query.filter_by(supply_record_id=record_id).order_by(SupplyBatch.batch_date).all()
        return jsonify({
            'success': True,
            'data': [batch.to_dict() for batch in batches]
        })
    except Exception as e:
        return jsonify({'success': False, 'message': str(e)}), 500


@supply_bp.route('/batches/<int:batch_id>/items', methods=['GET'])
@cross_origin()
def get_supply_items(batch_id):
    """获取特定批次的订单明细（三级列表）"""
    try:
        batch = SupplyBatch.query.get(batch_id)
        if not batch:
            return jsonify({'success': False, 'message': '批次不存在'}), 404
        
        items = SupplyItem.query.filter_by(supply_batch_id=batch_id).all()
        return jsonify({
            'success': True,
            'data': [item.to_dict() for item in items]
        })
    except Exception as e:
        return jsonify({'success': False, 'message': str(e)}), 500


@supply_bp.route('/items/<int:item_id>/arrive', methods=['PUT'])
@cross_origin()
def update_item_arrival(item_id):
    """更新单个 item 的到货状态（勾选checkbox）"""
    try:
        data = request.get_json()
        is_arrived = data.get('is_arrived', False)
        
        # 获取 item
        item = SupplyItem.query.get(item_id)
        if not item:
            return jsonify({'success': False, 'message': '明细项不存在'}), 404
        
        # 记录旧状态
        old_status = item.is_arrived
        
        # 更新 item 状态
        item.is_arrived = is_arrived
        
        # 获取关联的批次和记录
        batch = SupplyBatch.query.get(item.supply_batch_id)
        record = SupplyRecord.query.get(batch.supply_record_id)
        
        # 更新批次和记录的到货数量
        if is_arrived and not old_status:
            # 从未到货变为已到货：增加数量
            batch.arrived_quantity += item.quantity
            record.total_arrived_quantity += item.quantity
        elif not is_arrived and old_status:
            # 从已到货变为未到货：减少数量
            batch.arrived_quantity -= item.quantity
            record.total_arrived_quantity -= item.quantity
        
        db.session.commit()
        
        return jsonify({
            'success': True,
            'message': '更新成功',
            'data': {
                'item': item.to_dict(),
                'batch': batch.to_dict(),
                'record': {
                    'id': record.id,
                    'total_arrived_quantity': record.total_arrived_quantity
                }
            }
        })
    except Exception as e:
        db.session.rollback()
        return jsonify({'success': False, 'message': str(e)}), 500


@supply_bp.route('/items/<int:item_id>/source-type', methods=['PUT'])
@cross_origin()
def update_item_source_type(item_id):
    """更新单个 item 的来源类型"""
    try:
        data = request.get_json()
        source_type = data.get('source_type')
        
        if not source_type or source_type not in ['purchase', 'direct', 'stock']:
            return jsonify({
                'success': False,
                'message': '无效的来源类型，必须是 purchase/direct/stock 之一'
            }), 400
        
        # 获取 item
        item = SupplyItem.query.get(item_id)
        if not item:
            return jsonify({'success': False, 'message': '明细项不存在'}), 404
        
        # 更新来源类型
        item.source_type = source_type
        
        db.session.commit()
        
        return jsonify({
            'success': True,
            'message': '来源类型更新成功',
            'data': item.to_dict()
        })
    except Exception as e:
        db.session.rollback()
        return jsonify({'success': False, 'message': str(e)}), 500


@supply_bp.route('', methods=['POST'])
@cross_origin()
def create_supply_record():
    """创建新的供应记录（用于测试/初始化）"""
    try:
        data = request.get_json()
        
        # 创建供应记录
        record = SupplyRecord(
            product_id=data.get('product_id'),
            total_purchased_quantity=data.get('total_purchased_quantity', 0),
            total_arrived_quantity=data.get('total_arrived_quantity', 0)
        )
        
        db.session.add(record)
        db.session.flush()  # 获取 record.id
        
        # 创建批次（如果提供）
        batches_data = data.get('batches', [])
        for batch_data in batches_data:
            batch_date_str = batch_data.get('batch_date')
            if batch_date_str:
                batch_date = datetime.strptime(batch_date_str, '%Y-%m-%d').date()
            else:
                batch_date = datetime.now().date()
            
            batch = SupplyBatch(
                supply_record_id=record.id,
                batch_date=batch_date,
                required_quantity=batch_data.get('required_quantity', 0),
                arrived_quantity=batch_data.get('arrived_quantity', 0)
            )
            db.session.add(batch)
            db.session.flush()  # 获取 batch.id
            
            # 创建明细项（如果提供）
            items_data = batch_data.get('items', [])
            for item_data in items_data:
                item = SupplyItem(
                    supply_batch_id=batch.id,
                    order_id=item_data.get('order_id'),
                    color=item_data.get('color'),
                    size=item_data.get('size'),
                    quantity=item_data.get('quantity', 1),
                    source_type=item_data.get('source_type', 'purchase'),
                    is_arrived=item_data.get('is_arrived', False)
                )
                db.session.add(item)
        
        db.session.commit()
        
        return jsonify({
            'success': True,
            'message': '创建成功',
            'data': record.to_dict()
        }), 201
    except Exception as e:
        db.session.rollback()
        return jsonify({'success': False, 'message': str(e)}), 500


@supply_bp.route('/<int:record_id>', methods=['DELETE'])
@cross_origin()
def delete_supply_record(record_id):
    """删除供应记录"""
    try:
        record = SupplyRecord.query.get(record_id)
        if not record:
            return jsonify({'success': False, 'message': '供应记录不存在'}), 404
        
        db.session.delete(record)
        db.session.commit()
        
        return jsonify({
            'success': True,
            'message': '删除成功'
        })
    except Exception as e:
        db.session.rollback()
        return jsonify({'success': False, 'message': str(e)}), 500


@supply_bp.route('/generate-from-orders', methods=['POST'])
@cross_origin()
def generate_from_orders():
    """从订单生成供应记录"""
    try:
        data = request.get_json()
        order_ids = data.get('order_ids', [])
        
        if not order_ids:
            return jsonify({'success': False, 'message': '未选择订单'}), 400
        
        # 1. 查询订单
        orders = Order.query.filter(Order.id.in_(order_ids)).all()
        
        if not orders:
            return jsonify({'success': False, 'message': '未找到订单'}), 404
        
        # 2. 按 product_id 聚合数据
        aggregation = {}
        
        for order in orders:
            order_date = order.created_at.date()
            order_id = str(order.id)  # 使用订单数字ID而不是订单编号
            
            # 解析 products JSON 字段
            try:
                if isinstance(order.products, str):
                    products = json.loads(order.products)
                elif isinstance(order.products, list):
                    products = order.products
                else:
                    continue
            except (json.JSONDecodeError, TypeError):
                continue
            
            for product in products:
                product_id = product.get('product_id')
                if not product_id:
                    continue
                
                # 转为字符串
                product_id_str = str(product_id)
                
                # 初始化聚合结构
                if product_id_str not in aggregation:
                    aggregation[product_id_str] = {
                        'total_quantity': 0,
                        'batches': {}
                    }
                
                # 初始化日期批次
                if order_date not in aggregation[product_id_str]['batches']:
                    aggregation[product_id_str]['batches'][order_date] = []
                
                # 添加明细项
                aggregation[product_id_str]['batches'][order_date].append({
                    'order_id': order_id,  # 存储订单数字ID
                    'color': product.get('color', ''),
                    'size': product.get('size', ''),
                    'quantity': product.get('quantity', 1),
                    'source_type': 'purchase'
                })
                
                # 累加总数量
                aggregation[product_id_str]['total_quantity'] += product.get('quantity', 1)
        
        # 3. 创建/更新供应记录
        created_records = 0
        updated_records = 0
        created_batches = 0
        updated_batches = 0
        created_items = 0
        
        for product_id_str, agg_data in aggregation.items():
            # 查找或创建供应记录
            record = SupplyRecord.query.filter_by(product_id=product_id_str).first()
            
            if record:
                # 更新：累加采购数量
                record.total_purchased_quantity += agg_data['total_quantity']
                updated_records += 1
            else:
                # 创建新记录
                record = SupplyRecord(
                    product_id=product_id_str,
                    total_purchased_quantity=agg_data['total_quantity'],
                    total_arrived_quantity=0
                )
                db.session.add(record)
                created_records += 1
            
            db.session.flush()
            
            # 为每个日期创建/更新批次
            for batch_date, items in agg_data['batches'].items():
                batch_qty = sum(item['quantity'] for item in items)
                
                # 查找该日期的批次
                batch = SupplyBatch.query.filter_by(
                    supply_record_id=record.id,
                    batch_date=batch_date
                ).first()
                
                if batch:
                    # 更新：累加数量
                    batch.required_quantity += batch_qty
                    updated_batches += 1
                else:
                    # 创建新批次
                    batch = SupplyBatch(
                        supply_record_id=record.id,
                        batch_date=batch_date,
                        required_quantity=batch_qty,
                        arrived_quantity=0
                    )
                    db.session.add(batch)
                    created_batches += 1
                
                db.session.flush()
                
                # 创建明细项（始终新建）
                for item_data in items:
                    item = SupplyItem(
                        supply_batch_id=batch.id,
                        order_id=item_data['order_id'],
                        color=item_data['color'],
                        size=item_data['size'],
                        quantity=item_data['quantity'],
                        source_type=item_data['source_type'],
                        is_arrived=False
                    )
                    db.session.add(item)
                    created_items += 1
        
        db.session.commit()
        
        return jsonify({
            'success': True,
            'message': '供应记录生成成功',
            'data': {
                'created_records': created_records,
                'updated_records': updated_records,
                'created_batches': created_batches,
                'updated_batches': updated_batches,
                'created_items': created_items,
                'total_products': len(aggregation)
            }
        })
        
    except Exception as e:
        db.session.rollback()
        return jsonify({'success': False, 'message': str(e)}), 500

