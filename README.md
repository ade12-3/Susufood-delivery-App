from flask import Flask, jsonify, request
from flask_cors import CORS
from firebase_admin import credentials, db, firestore
import firebase_admin
import os
from dotenv import load_dotenv
from datetime import datetime
import jwt

load_dotenv()

app = Flask(__name__)
CORS(app)

# Firebase Configuration
firebase_config = {
    "type": "service_account",
    "project_id": os.getenv("FIREBASE_PROJECT_ID"),
    "private_key_id": os.getenv("FIREBASE_PRIVATE_KEY_ID"),
    "private_key": os.getenv("FIREBASE_PRIVATE_KEY"),
    "client_email": os.getenv("FIREBASE_CLIENT_EMAIL"),
    "client_id": os.getenv("FIREBASE_CLIENT_ID"),
    "auth_uri": "https://accounts.google.com/o/oauth2/auth",
    "token_uri": "https://oauth2.googleapis.com/token",
    "auth_provider_x509_cert_url": "https://www.googleapis.com/oauth2/v1/certs",
    "client_x509_cert_url": os.getenv("FIREBASE_CERT_URL"),
}

# Initialize Firebase
cred = credentials.Certificate(firebase_config)
firebase_admin.initialize_app(cred, {"databaseURL": os.getenv("FIREBASE_DATABASE_URL")})
db_firestore = firestore.client()

# ==================== AUTHENTICATION ROUTES ====================

@app.route('/api/auth/signup', methods=['POST'])
def signup():
    """User registration"""
    try:
        data = request.json
        email = data.get('email')
        password = data.get('password')
        name = data.get('name')
        
        if not email or not password or not name:
            return jsonify({"error": "Missing required fields"}), 400
        
        # Create user in Firestore
        user_doc = {
            "email": email,
            "name": name,
            "created_at": datetime.now(),
            "cart": [],
            "orders": []
        }
        
        db_firestore.collection('users').document(email).set(user_doc)
        
        return jsonify({"message": "User created successfully", "user": user_doc}), 201
    
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/auth/login', methods=['POST'])
def login():
    """User login"""
    try:
        data = request.json
        email = data.get('email')
        password = data.get('password')
        
        if not email or not password:
            return jsonify({"error": "Email and password required"}), 400
        
        # Verify user exists in Firestore
        user = db_firestore.collection('users').document(email).get()
        
        if not user.exists:
            return jsonify({"error": "User not found"}), 404
        
        # Generate JWT token
        token = jwt.encode({"email": email}, os.getenv("JWT_SECRET", "secret"), algorithm="HS256")
        
        return jsonify({"message": "Login successful", "token": token, "email": email}), 200
    
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/auth/profile', methods=['GET'])
def get_profile():
    """Get user profile"""
    try:
        email = request.headers.get('X-User-Email')
        user = db_firestore.collection('users').document(email).get()
        
        if not user.exists:
            return jsonify({"error": "User not found"}), 404
        
        return jsonify(user.to_dict()), 200
    
    except Exception as e:
        return jsonify({"error": str(e)}), 500

# ==================== MENU ROUTES ====================

@app.route('/api/menu', methods=['GET'])
def get_menu():
    """Get all food items"""
    try:
        foods = db_firestore.collection('foods').stream()
        food_list = [food.to_dict() for food in foods]
        
        return jsonify({"foods": food_list}), 200
    
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/menu', methods=['POST'])
def add_food():
    """Add new food item (Admin only)"""
    try:
        data = request.json
        name = data.get('name')
        price = data.get('price')
        description = data.get('description', '')
        image_url = data.get('image_url', '')
        
        if not name or not price:
            return jsonify({"error": "Name and price required"}), 400
        
        food_doc = {
            "name": name,
            "price": price,
            "description": description,
            "image_url": image_url,
            "created_at": datetime.now()
        }
        
        db_firestore.collection('foods').add(food_doc)
        
        return jsonify({"message": "Food item added", "food": food_doc}), 201
    
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/menu/search', methods=['GET'])
def search_menu():
    """Search food items"""
    try:
        query = request.args.get('q', '').lower()
        foods = db_firestore.collection('foods').stream()
        results = [food.to_dict() for food in foods if query in food.to_dict().get('name', '').lower()]
        
        return jsonify({"results": results}), 200
    
    except Exception as e:
        return jsonify({"error": str(e)}), 500

# ==================== CART ROUTES ====================

@app.route('/api/cart', methods=['GET'])
def get_cart():
    """Get user's cart"""
    try:
        email = request.headers.get('X-User-Email')
        user = db_firestore.collection('users').document(email).get()
        
        if not user.exists:
            return jsonify({"error": "User not found"}), 404
        
        cart = user.to_dict().get('cart', [])
        total = sum(item.get('price', 0) * item.get('quantity', 1) for item in cart)
        
        return jsonify({"cart": cart, "total": total}), 200
    
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/cart/add', methods=['POST'])
def add_to_cart():
    """Add item to cart"""
    try:
        email = request.headers.get('X-User-Email')
        data = request.json
        item = data.get('item')
        
        user_ref = db_firestore.collection('users').document(email)
        user = user_ref.get()
        
        if not user.exists:
            return jsonify({"error": "User not found"}), 404
        
        cart = user.to_dict().get('cart', [])
        cart.append(item)
        user_ref.update({"cart": cart})
        
        return jsonify({"message": "Item added to cart", "cart": cart}), 200
    
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/cart/remove', methods=['POST'])
def remove_from_cart():
    """Remove item from cart"""
    try:
        email = request.headers.get('X-User-Email')
        data = request.json
        item_id = data.get('item_id')
        
        user_ref = db_firestore.collection('users').document(email)
        user = user_ref.get()
        
        if not user.exists:
            return jsonify({"error": "User not found"}), 404
        
        cart = user.to_dict().get('cart', [])
        cart = [item for item in cart if item.get('id') != item_id]
        user_ref.update({"cart": cart})
        
        return jsonify({"message": "Item removed from cart", "cart": cart}), 200
    
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/cart/clear', methods=['POST'])
def clear_cart():
    """Clear entire cart"""
    try:
        email = request.headers.get('X-User-Email')
        user_ref = db_firestore.collection('users').document(email)
        user = user_ref.get()
        
        if not user.exists:
            return jsonify({"error": "User not found"}), 404
        
        user_ref.update({"cart": []})
        
        return jsonify({"message": "Cart cleared"}), 200
    
    except Exception as e:
        return jsonify({"error": str(e)}), 500

# ==================== ORDERS ROUTES ====================

@app.route('/api/orders', methods=['GET'])
def get_orders():
    """Get user's order history"""
    try:
        email = request.headers.get('X-User-Email')
        user = db_firestore.collection('users').document(email).get()
        
        if not user.exists:
            return jsonify({"error": "User not found"}), 404
        
        orders = user.to_dict().get('orders', [])
        
        return jsonify({"orders": orders}), 200
    
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/orders/create', methods=['POST'])
def create_order():
    """Create a new order"""
    try:
        email = request.headers.get('X-User-Email')
        data = request.json
        cart_items = data.get('items', [])
        delivery_address = data.get('delivery_address')
        
        user_ref = db_firestore.collection('users').document(email)
        user = user_ref.get()
        
        if not user.exists:
            return jsonify({"error": "User not found"}), 404
        
        order = {
            "order_id": db_firestore.collection('orders').document().id,
            "email": email,
            "items": cart_items,
            "total": sum(item.get('price', 0) * item.get('quantity', 1) for item in cart_items),
            "status": "pending",
            "delivery_address": delivery_address,
            "created_at": datetime.now(),
            "updated_at": datetime.now()
        }
        
        db_firestore.collection('orders').document(order['order_id']).set(order)
        
        # Add to user's orders
        orders = user.to_dict().get('orders', [])
        orders.append(order)
        user_ref.update({"orders": orders, "cart": []})
        
        return jsonify({"message": "Order created", "order": order}), 201
    
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/orders/<order_id>', methods=['GET'])
def get_order_details(order_id):
    """Get order details"""
    try:
        order = db_firestore.collection('orders').document(order_id).get()
        
        if not order.exists:
            return jsonify({"error": "Order not found"}), 404
        
        return jsonify(order.to_dict()), 200
    
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/orders/<order_id>/status', methods=['PUT'])
def update_order_status(order_id):
    """Update order status (Admin only)"""
    try:
        data = request.json
        status = data.get('status')
        
        if status not in ['pending', 'preparing', 'on_the_way', 'delivered', 'cancelled']:
            return jsonify({"error": "Invalid status"}), 400
        
        db_firestore.collection('orders').document(order_id).update({
            "status": status,
            "updated_at": datetime.now()
        })
        
        return jsonify({"message": f"Order status updated to {status}"}), 200
    
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/orders/<order_id>/cancel', methods=['POST'])
def cancel_order(order_id):
    """Cancel an order"""
    try:
        order = db_firestore.collection('orders').document(order_id).get()
        
        if not order.exists:
            return jsonify({"error": "Order not found"}), 404
        
        order_data = order.to_dict()
        if order_data.get('status') == 'delivered':
            return jsonify({"error": "Cannot cancel delivered order"}), 400
        
        db_firestore.collection('orders').document(order_id).update({
            "status": "cancelled",
            "updated_at": datetime.now()
        })
        
        return jsonify({"message": "Order cancelled"}), 200
    
    except Exception as e:
        return jsonify({"error": str(e)}), 500

# ==================== PAYMENT ROUTES ====================

@app.route('/api/payments/process', methods=['POST'])
def process_payment():
    """Process payment for order"""
    try:
        data = request.json
        order_id = data.get('order_id')
        amount = data.get('amount')
        payment_method = data.get('payment_method')  # 'card', 'paypal', etc.
        
        # Create payment record
        payment = {
            "order_id": order_id,
            "amount": amount,
            "payment_method": payment_method,
            "status": "completed",
            "created_at": datetime.now()
        }
        
        db_firestore.collection('payments').add(payment)
        
        # Update order status
        db_firestore.collection('orders').document(order_id).update({
            "payment_status": "paid",
            "status": "preparing"
        })
        
        return jsonify({"message": "Payment processed", "payment": payment}), 200
    
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/payments/<order_id>', methods=['GET'])
def get_payment_status(order_id):
    """Get payment status for order"""
    try:
        payments = db_firestore.collection('payments').where('order_id', '==', order_id).stream()
        payment_list = [payment.to_dict() for payment in payments]
        
        if not payment_list:
            return jsonify({"error": "Payment not found"}), 404
        
        return jsonify({"payment": payment_list[0]}), 200
    
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/payments/refund', methods=['POST'])
def refund_payment():
    """Process refund"""
    try:
        data = request.json
        order_id = data.get('order_id')
        reason = data.get('reason')
        
        db_firestore.collection('refunds').add({
            "order_id": order_id,
            "reason": reason,
            "status": "processed",
            "created_at": datetime.now()
        })
        
        db_firestore.collection('orders').document(order_id).update({
            "payment_status": "refunded"
        })
        
        return jsonify({"message": "Refund processed"}), 200
    
    except Exception as e:
        return jsonify({"error": str(e)}), 500

# ==================== ERROR HANDLING ====================

@app.route('/api/health', methods=['GET'])
def health_check():
    """Health check endpoint"""
    return jsonify({"status": "healthy"}), 200

@app.errorhandler(404)
def not_found(error):
    return jsonify({"error": "Route not found"}), 404

@app.errorhandler(500)
def internal_error(error):
    return jsonify({"error": "Internal server error"}), 500

# ==================== RUN APP ====================

if __name__ == '__main__':
    app.run(debug=True, host='0.0.0.0', port=5000)
