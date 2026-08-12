import tkinter as tk
from tkinter import messagebox, ttk
import time
from datetime import datetime

class ParkingApp:
    def __init__(self, root):
        self.root = root
        self.root.title("Parking Management System")
        self.root.geometry("400x500")
        self.current_user = None
        self.current_role = None
        self.current_mall = None  # Track which mall the manager is assigned to
        self.parking_sessions = {}  # Track active parking sessions
        
        # Hardcoded Super Admin credentials
        self.super_admin_username = "admin"
        self.super_admin_password = "admin123"
        
        self.show_login_screen()
    
    def clear_window(self):
        """Clear all widgets from the window"""
        for widget in self.root.winfo_children():
            widget.destroy()
    
    def show_login_screen(self):
        """Display login/registration screen"""
        self.clear_window()
        self.root.geometry("350x550")
        
        tk.Label(self.root, text="Parking Management System", font=("Arial", 16, "bold")).pack(pady=20)
        
        tk.Label(self.root, text="Username:").pack(pady=(10,0))
        self.name_entry = tk.Entry(self.root)
        self.name_entry.pack()
        
        tk.Label(self.root, text="Password").pack(pady=(10,0))
        self.pwd_entry = tk.Entry(self.root, show="*")
        self.pwd_entry.pack()
        
        tk.Label(self.root, text="License Plate (for customers only)").pack(pady=(10,0))
        self.reg_number = tk.Entry(self.root)
        self.reg_number.pack()
        
        tk.Label(self.root, text="Select Role:").pack(pady=(10,0))
        user_levels = ["Customer", "Mall Manager"]
        self.role_dropdown = ttk.Combobox(self.root, values=user_levels, state="readonly")
        self.role_dropdown.set("Customer")
        self.role_dropdown.pack(pady=10)
        
        tk.Button(self.root, text="Register", command=self.register_user, width=20).pack(pady=5)
        tk.Button(self.root, text="Login", command=self.login_user, width=20).pack(pady=5)
        
        # Separator
        ttk.Separator(self.root, orient='horizontal').pack(fill='x', pady=20)
        
        tk.Label(self.root, text="Mall Manager Setup:", font=("Arial", 10, "bold")).pack()
        tk.Button(self.root, text="Register a Mall", command=self.show_mall_registration, 
                 width=20, bg="#FFE4B5").pack(pady=5)
    
    def register_user(self):
        """Register a new user"""
        name = self.name_entry.get().strip()
        pwd = self.pwd_entry.get().strip()
        reg = self.reg_number.get().strip()
        role = self.role_dropdown.get()
        
        if not name or not pwd:
            messagebox.showerror("Error", "Username and password are required")
            return
        
        # Prevent registration with admin credentials
        if name.lower() == self.super_admin_username:
            messagebox.showerror("Error", "This username is reserved for system use")
            return
        
        # License plate is required only for customers
        if role == "Customer" and not reg:
            messagebox.showerror("Error", "License plate is required for customers")
            return
        
        # Mall selection is required for Mall Managers
        if role == "Mall Manager":
            mall_name = self.select_mall_for_manager()
            if not mall_name:
                messagebox.showerror("Error", "You must select a mall to register as a manager")
                return
            reg = mall_name  # Store mall name in the reg_number field
        
        try:
            with open("users.txt", "r") as file:
                for line in file:
                    parts = line.strip().split(",")
                    if len(parts) >= 1 and parts[0] == name:
                        messagebox.showerror("Error", "Username already exists")
                        return
        except FileNotFoundError:
            pass
        
        with open("users.txt", "a") as file:
            file.write(f"{name},{pwd},{role},{reg}\n")
            messagebox.showinfo("Success", f"Registered as {role}.")
        
        # Clear fields
        self.name_entry.delete(0, tk.END)
        self.pwd_entry.delete(0, tk.END)
        self.reg_number.delete(0, tk.END)
        self.role_dropdown.set("Customer")
    
    def select_mall_for_manager(self):
        """Let manager select which mall they manage"""
        try:
            with open("malls.txt", "r") as file:
                malls = []
                for line in file:
                    parts = line.strip().split(",")
                    if len(parts) >= 1:
                        malls.append(parts[0])
            
            if not malls:
                messagebox.showerror("Error", "No malls available. Register a mall first.")
                return None
            
            # Create a selection window
            selection_window = tk.Toplevel(self.root)
            selection_window.title("Select Mall")
            selection_window.geometry("300x300")
            
            tk.Label(selection_window, text="Select a mall to manage:", font=("Arial", 12)).pack(pady=10)
            
            selected_mall = tk.StringVar()
            
            for mall in malls:
                tk.Radiobutton(selection_window, text=mall, variable=selected_mall, 
                              value=mall).pack(anchor=tk.W, padx=20)
            
            def confirm_selection():
                if selected_mall.get():
                    selection_window.destroy()
                else:
                    messagebox.showerror("Error", "Please select a mall")
            
            tk.Button(selection_window, text="Confirm", command=confirm_selection).pack(pady=10)
            
            self.root.wait_window(selection_window)
            return selected_mall.get() if selected_mall.get() else None
        
        except FileNotFoundError:
            messagebox.showerror("Error", "No malls found. Register a mall first.")
            return None
    
    def login_user(self):
        """Login a user"""
        name = self.name_entry.get().strip()
        pwd = self.pwd_entry.get().strip()
        reg = self.reg_number.get().strip()
        
        if not name or not pwd:
            messagebox.showerror("Error", "Please enter username and password")
            return
        
        # Check if Super Admin login
        if name == self.super_admin_username and pwd == self.super_admin_password:
            self.current_user = name
            self.current_role = "Super Admin"
            self.show_super_admin_dashboard()
            return
        
        # Check regular users
        try:
            with open("users.txt", "r") as file:
                for line in file:
                    parts = line.strip().split(",")
                    if len(parts) != 4:
                        continue
                    
                    stored_name, stored_pwd, stored_role, stored_reg = parts
                    
                    if name == stored_name and pwd == stored_pwd:
                        # For customers, also check license plate
                        if stored_role == "Customer" and reg != stored_reg:
                            messagebox.showerror("Failed", "Invalid license plate")
                            return
                        
                        self.current_user = name
                        self.current_role = stored_role
                        self.current_mall = stored_reg  # Store mall assignment
                        
                        if stored_role == "Mall Manager":
                            self.show_mall_dashboard()
                        else:
                            self.show_customer_dashboard()
                        return
            
            messagebox.showerror("Failed", "Invalid credentials")
        except FileNotFoundError:
            messagebox.showerror("Error", "No users found")
    
    def show_mall_registration(self):
        """Display mall registration screen"""
        self.clear_window()
        self.root.geometry("450x550")
        
        tk.Label(self.root, text="Mall Registration", font=("Arial", 14, "bold")).pack(pady=20)
        
        tk.Label(self.root, text="Mall Name:").pack(pady=(10,0))
        self.mall_entry = tk.Entry(self.root)
        self.mall_entry.pack()
        
        self.amount_label = tk.Label(self.root, text="Charge Amount (Daily Rate):")
        self.amount_label.pack(pady=(10,0))
        self.amount_entered = tk.Entry(self.root)
        self.amount_entered.pack()
        
        # Second amount field for capped rate
        self.amount2_label = tk.Label(self.root, text="Daily Max Cap:")
        self.amount2_label.pack(pady=(10,0))
        self.amount2_label.pack_forget()  # Hide initially
        self.amount2_entered = tk.Entry(self.root)
        self.amount2_entered.pack()
        self.amount2_entered.pack_forget()  # Hide initially
        
        tk.Label(self.root, text="Payment Type:").pack(pady=(10,0))
        payment_levels = ["Flat Rate (Daily)", "Hourly Rate", "Hourly with Daily Cap"]
        self.payment_type = ttk.Combobox(self.root, values=payment_levels, state="readonly")
        self.payment_type.set("Flat Rate (Daily)")
        self.payment_type.pack(pady=10)
        self.payment_type.bind("<<ComboboxSelected>>", self.on_payment_type_change)
        
        tk.Button(self.root, text="Register Mall", command=self.register_mall, width=20).pack(pady=10)
        tk.Button(self.root, text="Back to Login", command=self.show_login_screen, width=20).pack(pady=5)
    
    def on_payment_type_change(self, event=None):
        """Handle payment type selection change"""
        selected = self.payment_type.get()
        
        if selected == "Flat Rate (Daily)":
            self.amount_label.config(text="Daily Parking Fee (R per day):")
            self.amount2_label.pack_forget()
            self.amount2_entered.pack_forget()
        elif selected == "Hourly Rate":
            self.amount_label.config(text="Hourly Rate (R per hour):")
            self.amount2_label.pack_forget()
            self.amount2_entered.pack_forget()
        elif selected == "Hourly with Daily Cap":
            self.amount_label.config(text="Hourly Rate (R per hour):")
            self.amount2_label.config(text="Daily Max Cap (R per day):")
            self.amount2_label.pack(pady=(10,0))
            self.amount2_entered.pack()
        
        self.amount_entered.delete(0, tk.END)
        self.amount2_entered.delete(0, tk.END)
    
    def validate_amount(self):
        """Validate amount based on payment type"""
        amount = self.amount_entered.get().strip()
        
        if not amount:
            messagebox.showerror("Error", "Please enter an amount")
            return False
        
        try:
            amount_float = float(amount)
            if amount_float <= 0:
                messagebox.showerror("Error", "Amount must be greater than 0")
                return False
        except ValueError:
            messagebox.showerror("Error", "Amount must be a valid number")
            return False
        
        # Validate second amount if payment type is "Hourly with Daily Cap"
        if self.payment_type.get() == "Hourly with Daily Cap":
            amount2 = self.amount2_entered.get().strip()
            if not amount2:
                messagebox.showerror("Error", "Please enter a daily max cap")
                return False
            
            try:
                amount2_float = float(amount2)
                if amount2_float <= 0:
                    messagebox.showerror("Error", "Daily max cap must be greater than 0")
                    return False
                
                if amount2_float < amount_float:
                    messagebox.showerror("Error", "Daily max cap must be greater than hourly rate")
                    return False
            except ValueError:
                messagebox.showerror("Error", "Daily max cap must be a valid number")
                return False
        
        return True
    
    def register_mall(self):
        """Register a new mall"""
        mall_name = self.mall_entry.get().strip()
        amount = self.amount_entered.get().strip()
        payment = self.payment_type.get()
        
        if not mall_name:
            messagebox.showerror("Error", "Please enter a mall name")
            return
        
        if not amount:
            messagebox.showerror("Error", "Please enter an amount")
            return
        
        if not payment:
            messagebox.showerror("Error", "Please select a payment type")
            return
        
        if not self.validate_amount():
            return
        
        try:
            with open("malls.txt", "r") as file:
                for line in file:
                    parts = line.strip().split(",")
                    if len(parts) >= 1 and parts[0] == mall_name:
                        messagebox.showerror("Error", "Mall already registered")
                        return
        except FileNotFoundError:
            pass
        
        if payment == "Flat Rate (Daily)":
            record = f"{mall_name},{amount},Flat Rate (Daily),Flat Rate - R{amount}/day (unlimited parking duration)\n"
            success_msg = f"Registered {mall_name} with Daily Flat Rate of R{amount}"
        elif payment == "Hourly Rate":
            record = f"{mall_name},{amount},Hourly Rate,Hourly Rate - R{amount}/hour\n"
            success_msg = f"Registered {mall_name} with Hourly Rate of R{amount}/hour"
        elif payment == "Hourly with Daily Cap":
            amount2 = self.amount2_entered.get().strip()
            record = f"{mall_name},{amount},{amount2},Hourly with Daily Cap,Hourly Rate - R{amount}/hour (max R{amount2}/day)\n"
            success_msg = f"Registered {mall_name} with Hourly Rate of R{amount}/hour (capped at R{amount2}/day)"
        
        with open("malls.txt", "a") as file:
            file.write(record)
        
        messagebox.showinfo("Success", success_msg)
        
        self.mall_entry.delete(0, tk.END)
        self.amount_entered.delete(0, tk.END)
        self.amount2_entered.delete(0, tk.END)
        self.payment_type.set("Flat Rate (Daily)")
        self.show_login_screen()
    
    # ==================== SUPER ADMIN DASHBOARD ====================
    
    def show_super_admin_dashboard(self):
        """Display super admin dashboard"""
        self.clear_window()
        self.root.geometry("400x400")
        
        tk.Label(self.root, text=f"Super Admin Portal", 
                font=("Arial", 14, "bold")).pack(pady=20)
        
        tk.Label(self.root, text="Welcome, Super Admin!", font=("Arial", 12)).pack(pady=10)
        
        tk.Button(self.root, text="View All Users", command=self.view_all_users, 
                 width=25).pack(pady=5)
        tk.Button(self.root, text="View All Malls", command=self.view_all_malls_admin, 
                 width=25).pack(pady=5)
        tk.Button(self.root, text="View All Parking Sessions", command=self.view_all_parking, 
                 width=25).pack(pady=5)
        tk.Button(self.root, text="View System Statistics", command=self.view_statistics, 
                 width=25).pack(pady=5)
        tk.Button(self.root, text="Logout", command=self.show_login_screen, 
                 width=25, bg="#FFB6C6").pack(pady=20)
    
    def view_all_users(self):
        """View all registered users"""
        try:
            with open("users.txt", "r") as file:
                users = file.readlines()
            
            if not users:
                messagebox.showinfo("Users", "No users registered yet")
                return
            
            user_info = "All Registered Users:\n\n"
            customer_count = 0
            manager_count = 0
            
            for user in users:
                parts = user.strip().split(",")
                if len(parts) >= 3:
                    username, password, role = parts[0], parts[1], parts[2]
                    assignment = parts[3] if len(parts) >= 4 else "N/A"
                    
                    if role == "Customer":
                        user_info += f"Username: {username}\nRole: {role}\nLicense Plate: {assignment}\n\n"
                        customer_count += 1
                    elif role == "Mall Manager":
                        user_info += f"Username: {username}\nRole: {role}\nAssigned Mall: {assignment}\n\n"
                        manager_count += 1
            
            user_info += f"\n--- Summary ---\n"
            user_info += f"Customers: {customer_count}\n"
            user_info += f"Mall Managers: {manager_count}\n"
            user_info += f"Total Users: {len(users)}"
            
            messagebox.showinfo("All Users", user_info)
        except FileNotFoundError:
            messagebox.showinfo("Users", "No users found")
    
    def view_all_malls_admin(self):
        """View all registered malls (Admin version)"""
        try:
            with open("malls.txt", "r") as file:
                malls = file.readlines()
            
            if not malls:
                messagebox.showinfo("Malls", "No malls registered yet")
                return
            
            mall_info = "All Registered Malls:\n\n"
            for mall in malls:
                mall_info += mall.strip() + "\n\n"
            
            mall_info += f"\nTotal Malls: {len(malls)}"
            messagebox.showinfo("All Malls", mall_info)
        except FileNotFoundError:
            messagebox.showinfo("Malls", "No malls registered yet")
    
    def view_all_parking(self):
        """View all parking sessions"""
        try:
            with open("parking.txt", "r") as file:
                sessions = file.readlines()
            
            if not sessions:
                messagebox.showinfo("Parking Sessions", "No parking sessions found")
                return
            
            parking_info = "All Parking Sessions:\n\n"
            in_count = 0
            out_count = 0
            total_revenue = 0.0
            
            for session in sessions:
                parts = session.strip().split(",")
                if len(parts) >= 4:
                    license_plate, mall, timestamp, status = parts[0], parts[1], parts[2], parts[3]
                    cost = parts[4] if len(parts) >= 5 else "Pending"
                    
                    parking_info += f"License: {license_plate} | Mall: {mall} | Time: {timestamp} | Status: {status}\n"
                    
                    if status == "IN":
                        in_count += 1
                    elif status == "OUT":
                        out_count += 1
                        if cost != "Pending":
                            try:
                                total_revenue += float(cost)
                            except:
                                pass
                    
                    if cost != "Pending":
                        parking_info += f"Cost: R{cost}\n"
                    parking_info += "\n"
            
            parking_info += f"--- Summary ---\n"
            parking_info += f"Check-ins: {in_count}\n"
            parking_info += f"Check-outs: {out_count}\n"
            parking_info += f"Total Revenue: R{total_revenue:.2f}"
            
            messagebox.showinfo("All Parking Sessions", parking_info)
        except FileNotFoundError:
            messagebox.showinfo("Parking Sessions", "No parking sessions found")
    
    def view_statistics(self):
        """View system statistics"""
        try:
            # Count users by role
            users_by_role = {"Customer": 0, "Mall Manager": 0}
            try:
                with open("users.txt", "r") as file:
                    for line in file:
                        parts = line.strip().split(",")
                        if len(parts) >= 3:
                            role = parts[2]
                            if role in users_by_role:
                                users_by_role[role] += 1
            except FileNotFoundError:
                pass
            
            # Count malls
            mall_count = 0
            try:
                with open("malls.txt", "r") as file:
                    mall_count = len(file.readlines())
            except FileNotFoundError:
                pass
            
            # Calculate parking statistics
            total_sessions = 0
            total_revenue = 0.0
            try:
                with open("parking.txt", "r") as file:
                    for line in file:
                        parts = line.strip().split(",")
                        if len(parts) >= 5 and parts[3] == "OUT":
                            total_sessions += 1
                            try:
                                total_revenue += float(parts[4])
                            except:
                                pass
            except FileNotFoundError:
                pass
            
            stats = "System Statistics:\n\n"
            stats += f"Total Users: {sum(users_by_role.values())}\n"
            stats += f"  - Customers: {users_by_role['Customer']}\n"
            stats += f"  - Mall Managers: {users_by_role['Mall Manager']}\n\n"
            stats += f"Total Malls: {mall_count}\n\n"
            stats += f"Parking Statistics:\n"
            stats += f"  - Total Sessions: {total_sessions}\n"
            stats += f"  - Total Revenue: R{total_revenue:.2f}"
            
            messagebox.showinfo("System Statistics", stats)
        except Exception as e:
            messagebox.showerror("Error", f"Error calculating statistics: {str(e)}")
    
    # ==================== MALL MANAGER DASHBOARD ====================
    
    def show_mall_dashboard(self):
        """Display mall manager dashboard"""
        self.clear_window()
        self.root.geometry("450x350")
        
        tk.Label(self.root, text=f"Manager Portal - {self.current_user}", 
                font=("Arial", 14, "bold")).pack(pady=20)
        
        tk.Label(self.root, text=f"Assigned Mall: {self.current_mall}", 
                font=("Arial", 12, "italic"), fg="blue").pack(pady=5)
        
        tk.Label(self.root, text="Welcome, Mall Manager!", font=("Arial", 12)).pack(pady=10)
        
        tk.Button(self.root, text="View Mall Details", command=self.view_mall_details, 
                 width=25).pack(pady=5)
        tk.Button(self.root, text="View Parking Sessions at My Mall", command=self.view_mall_parking, 
                 width=25).pack(pady=5)
        tk.Button(self.root, text="View Mall Revenue", command=self.view_mall_revenue, 
                 width=25).pack(pady=5)
        tk.Button(self.root, text="Logout", command=self.show_login_screen, 
                 width=25, bg="#FFB6C6").pack(pady=20)
    
    def view_mall_details(self):
        """View details of the manager's assigned mall"""
        try:
            with open("malls.txt", "r") as file:
                for line in file:
                    parts = line.strip().split(",")
                    if len(parts) >= 1 and parts[0] == self.current_mall:
                        mall_details = f"Mall: {parts[0]}\n\n"
                        if len(parts) >= 4:
                            mall_details += parts[-1]
                        messagebox.showinfo("Mall Details", mall_details)
                        return
        except FileNotFoundError:
            pass
        
        messagebox.showerror("Error", "Mall not found")
    
    def view_mall_parking(self):
        """View parking sessions at manager's assigned mall"""
        try:
            with open("parking.txt", "r") as file:
                parking_info = f"Parking Sessions at {self.current_mall}:\n\n"
                found = False
                
                for line in file:
                    parts = line.strip().split(",")
                    if len(parts) >= 4 and parts[1] == self.current_mall:
                        found = True
                        license_plate, mall, timestamp, status = parts[0], parts[1], parts[2], parts[3]
                        cost = parts[4] if len(parts) >= 5 else "Pending"
                        
                        parking_info += f"License: {license_plate} | Time: {timestamp} | Status: {status}\n"
                        if cost != "Pending":
                            parking_info += f"Cost: R{cost}\n"
                        parking_info += "\n"
                
                if not found:
                    parking_info += "No parking sessions found"
        
        except FileNotFoundError:
            parking_info = "No parking sessions found"
        
        messagebox.showinfo("Parking Sessions", parking_info)
    
    def view_mall_revenue(self):
        """View revenue generated at manager's assigned mall"""
        try:
            with open("parking.txt", "r") as file:
                total_revenue = 0.0
                sessions_count = 0
                
                for line in file:
                    parts = line.strip().split(",")
                    if len(parts) >= 5 and parts[1] == self.current_mall and parts[3] == "OUT":
                        sessions_count += 1
                        try:
                            total_revenue += float(parts[4])
                        except:
                            pass
        except FileNotFoundError:
            sessions_count = 0
            total_revenue = 0.0
        
        revenue_info = f"Revenue Report for {self.current_mall}:\n\n"
        revenue_info += f"Total Completed Sessions: {sessions_count}\n"
        revenue_info += f"Total Revenue: R{total_revenue:.2f}"
        
        messagebox.showinfo("Mall Revenue", revenue_info)
    
    # ==================== CUSTOMER DASHBOARD ====================
    
    def show_customer_dashboard(self):
        """Display customer dashboard"""
        self.clear_window()
        self.root.geometry("400x300")
        
        tk.Label(self.root, text=f"Customer Portal - {self.current_user}", 
                font=("Arial", 14, "bold")).pack(pady=20)
        tk.Label(self.root, text=f"License Plate: {self.current_user}", 
                font=("Arial", 10)).pack(pady=5)
        
        tk.Button(self.root, text="Select Mall for Parking", command=self.show_mall_selection, 
                 width=25, bg="#90EE90").pack(pady=5)
        tk.Button(self.root, text="View Parking History", command=self.view_parking_history, 
                 width=25, bg="#FFD700").pack(pady=5)
        tk.Button(self.root, text="Logout", command=self.show_login_screen, 
                 width=25, bg="#FFB6C6").pack(pady=20)
    
    def show_mall_selection(self):
        """Display mall selection for parking"""
        self.clear_window()
        self.root.geometry("400x400")
        
        tk.Label(self.root, text="Select a Mall", font=("Arial", 14, "bold")).pack(pady=20)
        
        try:
            with open("malls.txt", "r") as file:
                malls_list = []
                for line in file:
                    parts = line.strip().split(",")
                    # Handle both Flat/Hourly Rate (4 parts) and Hourly with Cap (5+ parts)
                    if len(parts) >= 4:
                        mall_name = parts[0]
                        amount = parts[1]
                        
                        # Check if this is an "Hourly with Daily Cap" (has 5+ parts)
                        if len(parts) >= 5 and "Hourly with" in line:
                            amount2 = parts[2]
                            payment_type = parts[-1]
                        else:
                            amount2 = None
                            payment_type = parts[-1]
                        
                        malls_list.append((mall_name, amount, amount2, payment_type))
            
            if not malls_list:
                messagebox.showerror("Error", "No malls available")
                self.show_customer_dashboard()
                return
            
            frame = tk.Frame(self.root)
            frame.pack(pady=10, padx=20, fill=tk.BOTH, expand=True)
            
            for mall_name, amount, amount2, payment_type in malls_list:
                btn_text = f"{mall_name}\n{payment_type}"
                tk.Button(frame, text=btn_text, width=35, height=3,
                         command=lambda m=mall_name, a=amount, a2=amount2, p=payment_type: 
                         self.show_parking_options(m, a, a2, p)).pack(pady=5)
            
            tk.Button(self.root, text="Back", command=self.show_customer_dashboard, 
                     width=20).pack(pady=10)
        
        except FileNotFoundError:
            messagebox.showerror("Error", "Malls.txt file not found")
            self.show_customer_dashboard()
    
    def show_parking_options(self, mall_name, amount, amount2, payment_type):
        """Display parking options for selected mall"""
        self.clear_window()
        self.root.geometry("500x600")
        
        tk.Label(self.root, text=f"Parking at {mall_name}", 
                font=("Arial", 14, "bold")).pack(pady=20)
        tk.Label(self.root, text=f"Rate: {payment_type}", font=("Arial", 10)).pack(pady=5)
        
        # Display pricing info based on type
        if "unlimited" in payment_type.lower():
            tk.Label(self.root, text=f"Pay R{amount} once and park all day!", 
                    font=("Arial", 9, "italic"), fg="green").pack(pady=5)
        elif "hourly" in payment_type.lower() and "cap" not in payment_type.lower():
            tk.Label(self.root, text=f"Pay R{amount} per hour of parking", 
                    font=("Arial", 9, "italic")).pack(pady=5)
        elif "cap" in payment_type.lower():
            tk.Label(self.root, text=f"Pay R{amount}/hour, capped at R{amount2}/day", 
                    font=("Arial", 9, "italic")).pack(pady=5)
        
        tk.Label(self.root, text="Parking Actions:", font=("Arial", 11, "bold")).pack(pady=15)
        
        # Display current parking status
        session_key = f"{self.current_user}_{mall_name}"
        if session_key in self.parking_sessions:
            start_time = self.parking_sessions[session_key]
            elapsed = datetime.now() - start_time
            hours = elapsed.total_seconds() / 3600
            cost = self.calculate_cost(float(amount), amount2, hours, payment_type)
            
            tk.Label(self.root, text=f"Active Parking Session", font=("Arial", 10, "bold"), fg="blue").pack(pady=5)
            tk.Label(self.root, text=f"Time parked: {int(hours)} hours {int((hours % 1) * 60)} minutes", 
                    font=("Arial", 9)).pack(pady=2)
            tk.Label(self.root, text=f"Current cost: R{cost:.2f}", 
                    font=("Arial", 9, "bold"), fg="green").pack(pady=2)
        
        def start_parking():
            session_key = f"{self.current_user}_{mall_name}"
            if session_key in self.parking_sessions:
                messagebox.showwarning("Warning", "You already have an active parking session at this mall!")
                return
            
            self.parking_sessions[session_key] = datetime.now()
            timestamp = time.strftime('%Y-%m-%d %H:%M:%S')
            with open("parking.txt", "a") as file:
                file.write(f"{self.current_user},{mall_name},{timestamp},IN\n")
            messagebox.showinfo("Success", f"Parking started at {mall_name}")
            self.show_parking_options(mall_name, amount, amount2, payment_type)
        
        def end_parking():
            session_key = f"{self.current_user}_{mall_name}"
            if session_key not in self.parking_sessions:
                messagebox.showwarning("Warning", "No active parking session at this mall!")
                return
            
            start_time = self.parking_sessions[session_key]
            elapsed = datetime.now() - start_time
            hours = elapsed.total_seconds() / 3600
            
            # Calculate final cost
            total_cost = self.calculate_cost(float(amount), amount2, hours, payment_type)
            
            timestamp = time.strftime('%Y-%m-%d %H:%M:%S')
            with open("parking.txt", "a") as file:
                file.write(f"{self.current_user},{mall_name},{timestamp},OUT,{total_cost:.2f}\n")
            
            del self.parking_sessions[session_key]
            
            messagebox.showinfo("Success", 
                              f"Parking ended at {mall_name}\n\n"
                              f"Duration: {int(hours)}h {int((hours % 1) * 60)}m\n"
                              f"Total Cost: R{total_cost:.2f}")
            self.show_customer_dashboard()
        
        def make_payment():
            session_key = f"{self.current_user}_{mall_name}"
            if session_key not in self.parking_sessions:
                messagebox.showinfo("Payment", "No active parking session")
                return
            
            start_time = self.parking_sessions[session_key]
            elapsed = datetime.now() - start_time
            hours = elapsed.total_seconds() / 3600
            cost = self.calculate_cost(float(amount), amount2, hours, payment_type)
            
            payment_info = f"{payment_type}\n\n"
            payment_info += f"Time parked: {int(hours)}h {int((hours % 1) * 60)}m\n"
            payment_info += f"Amount Due: R{cost:.2f}"
            messagebox.showinfo("Payment", payment_info)
        
        tk.Button(self.root, text="Start Parking", command=start_parking, 
                 width=25, bg="#90EE90").pack(pady=5)
        tk.Button(self.root, text="End Parking", command=end_parking, 
                 width=25, bg="#FFB6C6").pack(pady=5)
        tk.Button(self.root, text="View Payment Details", command=make_payment, 
                 width=25, bg="#87CEEB").pack(pady=5)
        tk.Button(self.root, text="Back", command=self.show_mall_selection, 
                 width=25).pack(pady=10)
    
    def calculate_cost(self, hourly_rate, daily_cap, hours, payment_type):
        """Calculate parking cost based on payment type and duration"""
        if "Flat Rate" in payment_type:
            # Flat daily rate regardless of duration
            return hourly_rate
        elif "Hourly with" in payment_type:
            # Hourly rate with a daily cap
            cost = hourly_rate * hours
            if daily_cap:
                return min(cost, float(daily_cap))
            return cost
        else:  # Hourly Rate
            # Pure hourly rate - charge for each full/partial hour
            # Round up partial hours to next hour
            return hourly_rate * (int(hours) + (1 if hours % 1 > 0 else 0))
    
    def view_parking_history(self):
        """Display parking history for current user"""
        try:
            with open("parking.txt", "r") as file:
                history_msg = f"Parking History:\n\n"
                found = False
                
                for line in file:
                    parts = line.strip().split(",")
                    if len(parts) >= 4 and parts[0] == self.current_user:
                        if len(parts) >= 5:  # Has cost information
                            history_msg += f"{parts[1]} - {parts[3]} at {parts[2]} (Cost: R{parts[4]})\n"
                        else:
                            history_msg += f"{parts[1]} - {parts[3]} at {parts[2]}\n"
                        found = True
                
                if not found:
                    history_msg += "No parking history found"
        
        except FileNotFoundError:
            history_msg = "No parking history found"
        
        messagebox.showinfo("History", history_msg)

if __name__ == "__main__":
    root = tk.Tk()
    app = ParkingApp(root)
    root.mainloop()