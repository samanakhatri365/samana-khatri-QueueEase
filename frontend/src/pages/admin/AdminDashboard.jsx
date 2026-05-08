import React, { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { Settings, BarChart3, Users, Hospital, Activity, LogOut, Plus, RefreshCw, Trash2, Edit, Loader2, MessageSquare, Download, Clock } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
    seedDepartments,
    getDepartments,
    getStaff,
    createStaff,
    addDepartment,
    updateDepartment,
    deleteDepartment,
    updateStaff,
    deleteStaff,
    resetQueue,
    getDailyAnalytics,
    getSystemConfig,
    updateSystemConfig
} from '../../services/api';
import { io } from 'socket.io-client';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
    ResponsiveContainer, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip,
    BarChart, Bar, Cell
} from 'recharts';

const AdminDashboard = () => {
    const { logout } = useAuth();
    const hourlyChartRef = useRef(null);
    const deptChartRef = useRef(null);
    const [activeTab, setActiveTab] = useState('analytics');
    const [departments, setDepartments] = useState([]);
    const [staff, setStaff] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [analyticsData, setAnalyticsData] = useState(null);

    // Use API data for hourly chart, fallback to mock data
    const hourlyData = analyticsData?.hourlyData?.length > 0 
        ? analyticsData.hourlyData.map(h => ({ time: h.hour, patients: h.tokens }))
        : [
            { time: '08:00', patients: 0 },
            { time: '10:00', patients: 0 },
            { time: '12:00', patients: 0 },
            { time: '14:00', patients: 0 },
            { time: '16:00', patients: 0 },
            { time: '18:00', patients: 0 },
        ];

    const deptChartData = departments.map(d => ({
        name: d.name,
        count: d.currentToken || 0
    }));

    // Form states
    const [showDeptModal, setShowDeptModal] = useState(false);
    const [showStaffModal, setShowStaffModal] = useState(false);
    const [showEditDeptModal, setShowEditDeptModal] = useState(false);
    const [showEditStaffModal, setShowEditStaffModal] = useState(false);
    const [newDept, setNewDept] = useState({ name: '', code: '', description: '', price: 450 });
    const [newStaff, setNewStaff] = useState({ name: '', email: '', password: '', departmentId: '' });
    const [editDept, setEditDept] = useState({ id: '', name: '', code: '', description: '', price: 450 });
    const [editStaff, setEditStaff] = useState({ id: '', name: '', departmentId: '', phone: '', isAvailable: true });

    // System Configuration State
    const [systemConfig, setSystemConfig] = useState({
        hospitalName: '',
        email: '',
        phone: '',
        address: '',
        latitude: '',
        longitude: '',
        tokenPrefix: 'Q-',
        maxQueueSize: 50,
        tokenTimeoutMins: 30,
        avgConsultationTime: 15,
        weekdayOpen: '09:00',
        weekdayClose: '17:00',
        weekendOpen: '10:00',
        weekendClose: '14:00'
    });
    const [configLoading, setConfigLoading] = useState(false);

    // Fetch System Config
    const fetchSystemConfig = async () => {
        try {
            const res = await getSystemConfig();
            setSystemConfig(prev => ({
                ...prev,
                ...res.data,
                latitude: Number.isFinite(Number(res.data?.latitude)) ? Number(res.data.latitude) : '',
                longitude: Number.isFinite(Number(res.data?.longitude)) ? Number(res.data.longitude) : ''
            }));
        } catch (error) {
            console.log('Failed to load system config:', error);
        }
    };

    // Handle config input change
    const handleConfigChange = (field, value) => {
        setSystemConfig(prev => ({ ...prev, [field]: value }));
    };

    // Save System Config
    const handleSaveConfig = async () => {
        setConfigLoading(true);
        try {
            await updateSystemConfig(systemConfig);
            alert('✅ Configuration saved successfully!');
        } catch (error) {
            alert('❌ Failed to save configuration: ' + (error.response?.data?.message || error.message));
        } finally {
            setConfigLoading(false);
        }
    };

    // Reset Config to last saved values
    const handleResetConfig = async () => {
        if (window.confirm('Reset to last saved values?')) {
            await fetchSystemConfig();
        }
    };

    const fetchData = async () => {
        setIsLoading(true);
        try {
            const [deptRes, staffRes] = await Promise.allSettled([
                getDepartments(),
                getStaff()
            ]);

            if (deptRes.status === 'fulfilled') {
                setDepartments(deptRes.value.data.departments || []);
            }
            if (staffRes.status === 'fulfilled') {
                setStaff(staffRes.value.data.staff || []);
            }

            // Fetch analytics data from API
            try {
                const analyticsRes = await getDailyAnalytics();
                setAnalyticsData(analyticsRes.data);
            } catch (err) {
                console.log('Analytics fetch skipped:', err);
            }
        } catch (error) {
            console.error("Failed to fetch admin data:", error);
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        fetchData();
        fetchSystemConfig();

        // Real-time updates for Admin (Trello Requirement)
        const socket = io(import.meta.env.VITE_API_URL || 'http://localhost:5000');


        return () => socket.disconnect();
    }, []);

    const handleAddDept = async (e) => {
        e.preventDefault();
        try {
            await addDepartment(newDept);
            setShowDeptModal(false);
            setNewDept({ name: '', code: '', description: '', price: 450 });
            fetchData();
        } catch (error) {
            alert(error.response?.data?.message || "Failed to add department");
        }
    };

    const handleAddStaff = async (e) => {
        e.preventDefault();
        const staffEmail = (newStaff.email || '').trim().toLowerCase();
        if (!staffEmail.endsWith('@hospital.com')) {
            alert('Staff email must use the @hospital.com domain');
            return;
        }
        try {
            await createStaff(newStaff);
            setShowStaffModal(false);
            setNewStaff({ name: '', email: '', password: '', departmentId: '' });
            fetchData();
        } catch (error) {
            alert(error.response?.data?.message || "Failed to add staff");
        }
    };

    const handleResetQueue = async (deptId) => {
        if (!window.confirm("Are you sure you want to reset the queue for this department?")) return;
        try {
            await resetQueue(deptId);
            alert("Queue reset successfully");
            await fetchData();
        } catch {
            alert("Failed to reset queue");
        }
    };

    const openEditDepartmentModal = (dept) => {
        setEditDept({
            id: dept._id,
            name: dept.name || '',
            code: dept.code || '',
            description: dept.description || '',
            price: dept.price ?? 450
        });
        setShowEditDeptModal(true);
    };

    const handleUpdateDepartment = async (e) => {
        e.preventDefault();
        try {
            await updateDepartment(editDept.id, {
                name: editDept.name,
                code: editDept.code,
                description: editDept.description,
                price: Number(editDept.price)
            });
            setShowEditDeptModal(false);
            await fetchData();
        } catch (error) {
            alert(error.response?.data?.message || 'Failed to update department');
        }
    };

    const handleDeleteDepartment = async (dept) => {
        if (!window.confirm(`Remove department ${dept.name}?`)) return;
        try {
            await deleteDepartment(dept._id);
            await fetchData();
        } catch (error) {
            alert(error.response?.data?.message || 'Failed to remove department');
        }
    };

    const openEditStaffModal = (member) => {
        setEditStaff({
            id: member._id,
            name: member.name || '',
            departmentId: member.departmentId?._id || '',
            phone: member.phone || '',
            isAvailable: member.isAvailable !== false
        });
        setShowEditStaffModal(true);
    };

    const handleUpdateStaff = async (e) => {
        e.preventDefault();
        try {
            await updateStaff(editStaff.id, {
                name: editStaff.name,
                departmentId: editStaff.departmentId || null,
                phone: editStaff.phone,
                isAvailable: editStaff.isAvailable
            });
            setShowEditStaffModal(false);
            await fetchData();
        } catch (error) {
            alert(error.response?.data?.message || 'Failed to update staff');
        }
    };

    const handleDeleteStaff = async (member) => {
        if (!window.confirm(`Remove staff member ${member.name}?`)) return;
        try {
            await deleteStaff(member._id);
            await fetchData();
        } catch (error) {
            alert(error.response?.data?.message || 'Failed to remove staff');
        }
    };

    // ─── Helper: Draw a line chart with filled area directly on jsPDF ───
    const drawLineChart = (doc, data, xKey, yKey, startX, startY, chartW, chartH, color) => {
        if (!data || data.length === 0) return;
        const margin = { top: 10, right: 10, bottom: 25, left: 30 };
        const plotX = startX + margin.left;
        const plotY = startY + margin.top;
        const plotW = chartW - margin.left - margin.right;
        const plotH = chartH - margin.top - margin.bottom;

        const maxVal = Math.max(...data.map(d => d[yKey]), 1);
        const yTicks = 5;

        // Background
        doc.setFillColor(248, 250, 252);
        doc.roundedRect(startX, startY, chartW, chartH, 3, 3, 'F');

        // Grid lines & Y-axis labels
        doc.setDrawColor(226, 232, 240);
        doc.setLineWidth(0.2);
        doc.setFontSize(7);
        doc.setTextColor(148, 163, 184);
        for (let i = 0; i <= yTicks; i++) {
            const yy = plotY + plotH - (i / yTicks) * plotH;
            doc.line(plotX, yy, plotX + plotW, yy);
            const label = Math.round((i / yTicks) * maxVal).toString();
            doc.text(label, plotX - 3, yy + 1.5, { align: 'right' });
        }

        // Compute points
        const points = data.map((d, i) => ({
            x: plotX + (i / (data.length - 1 || 1)) * plotW,
            y: plotY + plotH - (d[yKey] / maxVal) * plotH,
        }));

        // Filled area using a light tint of the line color (blended with white at ~15%)
        const r = parseInt(color.slice(1, 3), 16);
        const g = parseInt(color.slice(3, 5), 16);
        const b = parseInt(color.slice(5, 7), 16);
        const fillR = Math.round(r + (255 - r) * 0.85);
        const fillG = Math.round(g + (255 - g) * 0.85);
        const fillB = Math.round(b + (255 - b) * 0.85);
        doc.setFillColor(fillR, fillG, fillB);
        for (let i = 0; i < points.length - 1; i++) {
            const p1 = points[i];
            const p2 = points[i + 1];
            const baseY = plotY + plotH;
            // Draw filled polygon as two triangles
            doc.triangle(p1.x, p1.y, p2.x, p2.y, p1.x, baseY, 'F');
            doc.triangle(p2.x, p2.y, p2.x, baseY, p1.x, baseY, 'F');
        }

        // Line
        doc.setDrawColor(r, g, b);
        doc.setLineWidth(0.8);
        for (let i = 0; i < points.length - 1; i++) {
            doc.line(points[i].x, points[i].y, points[i + 1].x, points[i + 1].y);
        }

        // Data points (circles)
        doc.setFillColor(r, g, b);
        points.forEach(p => {
            doc.circle(p.x, p.y, 1.2, 'F');
        });

        // X-axis labels
        doc.setFontSize(7);
        doc.setTextColor(148, 163, 184);
        data.forEach((d, i) => {
            const x = plotX + (i / (data.length - 1 || 1)) * plotW;
            doc.text(String(d[xKey]), x, plotY + plotH + 8, { align: 'center' });
        });
    };

    // ─── Helper: Draw a column/bar chart directly on jsPDF ───
    const drawBarChart = (doc, data, xKey, yKey, startX, startY, chartW, chartH, colors) => {
        if (!data || data.length === 0) return;
        const margin = { top: 10, right: 10, bottom: 25, left: 30 };
        const plotX = startX + margin.left;
        const plotY = startY + margin.top;
        const plotW = chartW - margin.left - margin.right;
        const plotH = chartH - margin.top - margin.bottom;

        const maxVal = Math.max(...data.map(d => d[yKey]), 1);
        const yTicks = 5;

        // Background
        doc.setFillColor(248, 250, 252);
        doc.roundedRect(startX, startY, chartW, chartH, 3, 3, 'F');

        // Grid lines & Y-axis labels
        doc.setDrawColor(226, 232, 240);
        doc.setLineWidth(0.2);
        doc.setFontSize(7);
        doc.setTextColor(148, 163, 184);
        for (let i = 0; i <= yTicks; i++) {
            const yy = plotY + plotH - (i / yTicks) * plotH;
            doc.line(plotX, yy, plotX + plotW, yy);
            const label = Math.round((i / yTicks) * maxVal).toString();
            doc.text(label, plotX - 3, yy + 1.5, { align: 'right' });
        }

        // Bars
        const barCount = data.length;
        const gap = plotW * 0.15 / barCount;
        const barWidth = (plotW - gap * (barCount + 1)) / barCount;

        data.forEach((d, i) => {
            const barH = (d[yKey] / maxVal) * plotH;
            const x = plotX + gap + i * (barWidth + gap);
            const y = plotY + plotH - barH;

            const color = colors[i % colors.length];
            const r = parseInt(color.slice(1, 3), 16);
            const g = parseInt(color.slice(3, 5), 16);
            const b = parseInt(color.slice(5, 7), 16);
            doc.setFillColor(r, g, b);
            // Draw bar with rounded top corners
            doc.roundedRect(x, y, barWidth, barH, 2, 2, 'F');

            // Value on top
            doc.setFontSize(7);
            doc.setTextColor(r, g, b);
            doc.text(String(d[yKey]), x + barWidth / 2, y - 2, { align: 'center' });

            // X-axis label
            doc.setFontSize(6);
            doc.setTextColor(148, 163, 184);
            const label = String(d[xKey]);
            // Truncate long names
            const truncated = label.length > 10 ? label.substring(0, 9) + '…' : label;
            doc.text(truncated, x + barWidth / 2, plotY + plotH + 8, { align: 'center' });
        });
    };

    // PDF Export Function
    const exportToPDF = () => {
        if (!analyticsData) {
            alert('No analytics data available to export');
            return;
        }

        const doc = new jsPDF();
        const pageWidth = doc.internal.pageSize.getWidth();
        const contentWidth = pageWidth - 28; // 14mm margins on each side

        // Title
        doc.setFontSize(20);
        doc.setTextColor(16, 185, 129); // emerald color
        doc.text('QueueEase', pageWidth / 2, 20, { align: 'center' });
        doc.setFontSize(14);
        doc.setTextColor(30, 41, 59);
        doc.text('Daily Analytics Report', pageWidth / 2, 30, { align: 'center' });
        doc.setFontSize(10);
        doc.setTextColor(100, 116, 139);
        doc.text(`Generated: ${new Date().toLocaleString()}`, pageWidth / 2, 38, { align: 'center' });

        let yPos = 50;

        // Summary section
        doc.setFontSize(13);
        doc.setTextColor(30, 41, 59);
        doc.text('Summary', 14, yPos);
        yPos += 4;

        autoTable(doc, {
            startY: yPos,
            head: [['Metric', 'Value']],
            body: [
                ['Total Patients Served', String(analyticsData.totalServed || 0)],
                ['Average Wait Time (mins)', String(analyticsData.avgWaitTime || 0)],
            ],
            theme: 'grid',
            headStyles: { fillColor: [16, 185, 129], textColor: 255, fontStyle: 'bold' },
            styles: { fontSize: 10 },
            margin: { left: 14, right: 14 },
        });

        yPos = doc.lastAutoTable.finalY + 12;

        // ─── Hourly Patient Flow Line Chart ───
        if (hourlyData && hourlyData.length > 0) {
            if (yPos > 170) { doc.addPage(); yPos = 20; }
            doc.setFontSize(13);
            doc.setTextColor(30, 41, 59);
            doc.text('Hourly Patient Flow', 14, yPos);
            yPos += 6;
            const chartHeight = 70;
            drawLineChart(doc, hourlyData, 'time', 'patients', 14, yPos, contentWidth, chartHeight, '#10b981');
            yPos += chartHeight + 12;
        }

        // ─── Department Load Column Chart ───
        if (deptChartData && deptChartData.length > 0) {
            if (yPos > 170) { doc.addPage(); yPos = 20; }
            doc.setFontSize(13);
            doc.setTextColor(30, 41, 59);
            doc.text('Department Load', 14, yPos);
            yPos += 6;
            const chartHeight = 70;
            drawBarChart(doc, deptChartData, 'name', 'count', 14, yPos, contentWidth, chartHeight, ['#10b981', '#3b82f6']);
            yPos += chartHeight + 12;
        }

        // Doctor Breakdown
        if (analyticsData.doctorBreakdown && analyticsData.doctorBreakdown.length > 0) {
            if (yPos > 220) { doc.addPage(); yPos = 20; }
            doc.setFontSize(13);
            doc.setTextColor(30, 41, 59);
            doc.text('Doctor Performance', 14, yPos);
            yPos += 4;

            autoTable(doc, {
                startY: yPos,
                head: [['Doctor Name', 'Tokens Served']],
                body: analyticsData.doctorBreakdown.map(row => [
                    row.name || 'Unknown',
                    String(row.count),
                ]),
                theme: 'grid',
                headStyles: { fillColor: [59, 130, 246], textColor: 255, fontStyle: 'bold' },
                styles: { fontSize: 10 },
                margin: { left: 14, right: 14 },
            });

            yPos = doc.lastAutoTable.finalY + 12;
        }

        // Department Breakdown
        if (analyticsData.departmentBreakdown && analyticsData.departmentBreakdown.length > 0) {
            if (yPos > 220) { doc.addPage(); yPos = 20; }
            doc.setFontSize(13);
            doc.setTextColor(30, 41, 59);
            doc.text('Department Performance', 14, yPos);
            yPos += 4;

            autoTable(doc, {
                startY: yPos,
                head: [['Department', 'Total Tokens']],
                body: analyticsData.departmentBreakdown.map(row => [
                    row.departmentName || 'Unknown',
                    String(row.count),
                ]),
                theme: 'grid',
                headStyles: { fillColor: [139, 92, 246], textColor: 255, fontStyle: 'bold' },
                styles: { fontSize: 10 },
                margin: { left: 14, right: 14 },
            });

            yPos = doc.lastAutoTable.finalY + 12;
        }

        // Hourly Breakdown Table
        if (analyticsData.hourlyData && analyticsData.hourlyData.length > 0) {
            if (yPos > 220) { doc.addPage(); yPos = 20; }

            doc.setFontSize(13);
            doc.setTextColor(30, 41, 59);
            doc.text('Hourly Breakdown', 14, yPos);
            yPos += 4;

            autoTable(doc, {
                startY: yPos,
                head: [['Hour', 'Tokens']],
                body: analyticsData.hourlyData.map(row => [
                    String(row.hour),
                    String(row.tokens),
                ]),
                theme: 'grid',
                headStyles: { fillColor: [245, 158, 11], textColor: 255, fontStyle: 'bold' },
                styles: { fontSize: 10 },
                margin: { left: 14, right: 14 },
            });
        }

        // Footer
        const pageCount = doc.internal.getNumberOfPages();
        for (let i = 1; i <= pageCount; i++) {
            doc.setPage(i);
            doc.setFontSize(8);
            doc.setTextColor(148, 163, 184);
            doc.text(
                `QueueEase Analytics - Page ${i} of ${pageCount}`,
                pageWidth / 2,
                doc.internal.pageSize.getHeight() - 10,
                { align: 'center' }
            );
        }

        doc.save(`analytics_${new Date().toISOString().split('T')[0]}.pdf`);
    };

    const stats = [
        { label: 'Total Patients Today', value: analyticsData?.totalServed?.toString() || '0', icon: Users, color: 'text-primary' },
        { label: 'Avg. Wait Time', value: `${analyticsData?.avgWaitTime || 0}m`, icon: Clock, color: 'text-secondary' },
        { label: 'Staff Online', value: staff.length.toString(), icon: Hospital, color: 'text-accent' },
        { label: 'Active Depts', value: departments.length.toString(), icon: BarChart3, color: 'text-red-500' },
    ];

    return (
        <div className="min-h-screen bg-slate-50 flex">
            {/* Sidebar */}
            <aside className="w-64 bg-white border-r border-slate-200 hidden md:flex flex-col">
                <div className="p-6 border-b border-slate-200 flex items-center gap-2">
                    <Activity className="text-primary w-6 h-6" />
                    <span className="text-xl font-bold tracking-tight italic">QueueEase <span className="text-[10px] bg-slate-100 px-2 py-0.5 rounded text-slate-500 not-italic">ADMIN</span></span>
                </div>
                <nav className="flex-1 p-4 space-y-2">
                    {[
                        { id: 'analytics', label: 'Analytics', icon: BarChart3 },
                        { id: 'departments', label: 'Departments', icon: Hospital },
                        { id: 'staff', label: 'Staff Management', icon: Users },
                        { id: 'settings', label: 'System Config', icon: Settings },
                    ].map(item => (
                        <button
                            key={item.id}
                            onClick={() => setActiveTab(item.id)}
                            className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl font-medium transition-all ${activeTab === item.id ? 'bg-slate-900 text-white shadow-lg' : 'text-slate-600 hover:bg-slate-50'
                                }`}
                        >
                            <item.icon className="w-5 h-5" />
                            {item.label}
                        </button>
                    ))}
                    <Link
                        to="/admin/feedback"
                        className="w-full flex items-center gap-3 px-4 py-3 rounded-xl font-medium transition-all text-slate-600 hover:bg-slate-50"
                    >
                        <MessageSquare className="w-5 h-5" />
                        Patient Feedback
                    </Link>
                </nav>
                <div className="p-4 border-t border-slate-200">
                    <button onClick={logout} className="w-full flex items-center gap-3 px-4 py-3 text-red-500 hover:bg-red-50 rounded-xl transition-all font-medium">
                        <LogOut className="w-5 h-5" />
                        Logout
                    </button>
                </div>
            </aside>

            {/* Main Content */}
            <main className="flex-1 p-8 overflow-y-auto">
                <header className="flex justify-between items-center mb-10">
                    <div>
                        <h1 className="text-3xl font-bold text-slate-900">
                            {activeTab === 'analytics' && "Hospital Analytics"}
                            {activeTab === 'departments' && "Department Management"}
                            {activeTab === 'staff' && "Staff & Doctors"}
                            {activeTab === 'settings' && "System Configuration"}
                        </h1>
                        <p className="text-slate-500">
                            {activeTab === 'analytics' && "Monitor hospital efficiency and patient flow"}
                            {activeTab === 'departments' && "Configure and manage clinic departments"}
                            {activeTab === 'staff' && "Manage healthcare providers and support staff"}
                            {activeTab === 'settings' && "Configure global system parameters"}
                        </p>
                    </div>

                    <div className="flex gap-3">
                        {activeTab === 'analytics' && (
                            <button
                                onClick={exportToPDF}
                                className="px-6 py-3 bg-primary text-white font-bold rounded-xl hover:bg-emerald-700 transition-all flex items-center gap-2 shadow-lg shadow-primary/20"
                            >
                                <Download className="w-5 h-5" /> Export PDF
                            </button>
                        )}
                        {activeTab === 'departments' && (
                            <button onClick={() => setShowDeptModal(true)} className="px-6 py-3 bg-primary text-white font-bold rounded-xl hover:bg-emerald-700 transition-all flex items-center gap-2 shadow-lg shadow-primary/20">
                                <Plus className="w-5 h-5" /> Add Department
                            </button>
                        )}
                        {activeTab === 'staff' && (
                            <button onClick={() => setShowStaffModal(true)} className="px-6 py-3 bg-primary text-white font-bold rounded-xl hover:bg-emerald-700 transition-all flex items-center gap-2 shadow-lg shadow-primary/20">
                                <Plus className="w-5 h-5" /> Add Staff
                            </button>
                        )}
                        <button
                            onClick={async () => {
                                try {
                                    await seedDepartments();
                                    alert("Departments seeded successfully");
                                    fetchData();
                                } catch { alert("Seed failed"); }
                            }}
                            className="px-6 py-3 bg-slate-100 text-slate-600 font-bold rounded-xl hover:bg-slate-200 transition-all flex items-center gap-2"
                        >
                            <RefreshCw className="w-5 h-5" /> Seed Data
                        </button>
                    </div>
                </header>

                {isLoading ? (
                    <div className="flex items-center justify-center h-64"><Loader2 className="w-10 h-10 animate-spin text-primary" /></div>
                ) : (
                    <>
                        {activeTab === 'analytics' && (
                            <>
                                <section className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6 mb-12">
                                    {stats.map((item, idx) => (
                                        <div key={idx} className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm">
                                            <div className={`p-3 rounded-2xl bg-slate-50 w-fit mb-4 ${item.color}`}>
                                                <item.icon className="w-6 h-6" />
                                            </div>
                                            <div className="text-slate-500 text-sm font-medium">{item.label}</div>
                                            <div className="text-3xl font-black text-slate-900">{item.value}</div>
                                        </div>
                                    ))}
                                </section>

                                <div className="grid lg:grid-cols-2 gap-8 mb-12">
                                    <div ref={hourlyChartRef} className="bg-white p-8 rounded-[2.5rem] border border-slate-100 shadow-sm h-[400px]">
                                        <h3 className="text-xl font-bold text-slate-900 mb-6 flex items-center gap-2">
                                            <Activity className="w-5 h-5 text-primary" />
                                            Hourly Patient Flow
                                        </h3>
                                        <div className="h-[300px]">
                                            <ResponsiveContainer width="100%" height="100%">
                                                <AreaChart data={hourlyData}>
                                                    <defs>
                                                        <linearGradient id="colorPatients" x1="0" y1="0" x2="0" y2="1">
                                                            <stop offset="5%" stopColor="#10b981" stopOpacity={0.1} />
                                                            <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                                                        </linearGradient>
                                                    </defs>
                                                    <XAxis dataKey="time" axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 12 }} />
                                                    <YAxis axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 12 }} />
                                                    <Tooltip
                                                        contentStyle={{ backgroundColor: '#fff', borderRadius: '16px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                                                        itemStyle={{ color: '#10b981', fontWeight: 'bold' }}
                                                    />
                                                    <Area type="monotone" dataKey="patients" stroke="#10b981" strokeWidth={3} fillOpacity={1} fill="url(#colorPatients)" />
                                                </AreaChart>
                                            </ResponsiveContainer>
                                        </div>
                                    </div>

                                    <div ref={deptChartRef} className="bg-white p-8 rounded-[2.5rem] border border-slate-100 shadow-sm h-[400px]">
                                        <h3 className="text-xl font-bold text-slate-900 mb-6 flex items-center gap-2">
                                            <Hospital className="w-5 h-5 text-secondary" />
                                            Department Load
                                        </h3>
                                        <div className="h-[300px]">
                                            <ResponsiveContainer width="100%" height="100%">
                                                <BarChart data={deptChartData}>
                                                    <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 10 }} />
                                                    <YAxis axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 12 }} />
                                                    <Tooltip
                                                        contentStyle={{ backgroundColor: '#fff', borderRadius: '16px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                                                        cursor={{ fill: '#f8fafc' }}
                                                    />
                                                    <Bar dataKey="count" radius={[8, 8, 0, 0]}>
                                                        {deptChartData.map((entry, index) => (
                                                            <Cell key={`cell-${index}`} fill={index % 2 === 0 ? '#10b981' : '#3b82f6'} />
                                                        ))}
                                                    </Bar>
                                                </BarChart>
                                            </ResponsiveContainer>
                                        </div>
                                    </div>
                                </div>
                            </>
                        )}

                        {activeTab === 'departments' && (
                            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
                                {departments.map(dept => (
                                    <div key={dept._id} className="bg-white p-6 rounded-[2rem] border border-slate-100 shadow-sm hover:shadow-md transition-all group">
                                        <div className="flex justify-between items-start mb-4">
                                            <div className="w-12 h-12 bg-primary/10 text-primary rounded-2xl flex items-center justify-center font-bold text-xl">
                                                {dept.code}
                                            </div>
                                            <div className="flex items-center gap-1">
                                                <button onClick={() => openEditDepartmentModal(dept)} className="p-2 text-slate-400 hover:text-blue-500 transition-colors" title="Edit Department">
                                                    <Edit className="w-5 h-5" />
                                                </button>
                                                <button onClick={() => handleDeleteDepartment(dept)} className="p-2 text-slate-400 hover:text-red-500 transition-colors" title="Remove Department">
                                                    <Trash2 className="w-5 h-5" />
                                                </button>
                                                <button onClick={() => handleResetQueue(dept._id)} className="p-2 text-slate-400 hover:text-amber-500 transition-colors" title="Reset Queue">
                                                    <RefreshCw className="w-5 h-5" />
                                                </button>
                                            </div>
                                        </div>
                                        <h3 className="text-xl font-bold text-slate-900 mb-1">{dept.name}</h3>
                                        <p className="text-slate-500 text-sm mb-6 line-clamp-2">{dept.description || 'No description provided'}</p>
                                        <div className="mb-4">
                                            <span className="text-sm font-bold text-emerald-600 bg-emerald-50 px-3 py-1 rounded-full">Rs. {dept.price || 450}/token</span>
                                        </div>
                                        <div className="flex items-center justify-between pt-6 border-t border-slate-50">
                                            <div>
                                                <div className="text-[10px] text-slate-400 uppercase font-bold">Now Serving</div>
                                                <div className="text-xl font-black text-primary">#{dept.nowServing || 0}</div>
                                            </div>
                                            <div>
                                                <div className="text-[10px] text-slate-400 uppercase font-bold text-right">Total Patients</div>
                                                <div className="text-xl font-black text-slate-900 text-right">{dept.currentToken || 0}</div>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}

                        {activeTab === 'staff' && (
                            <div className="bg-white rounded-[2rem] border border-slate-100 shadow-sm overflow-hidden">
                                <table className="w-full text-left border-collapse">
                                    <thead className="bg-slate-50 text-slate-500 text-xs font-bold uppercase tracking-wider">
                                        <tr>
                                            <th className="px-8 py-4">Name</th>
                                            <th className="px-8 py-4">Email</th>
                                            <th className="px-8 py-4">Assigned Department</th>
                                            <th className="px-8 py-4">Status</th>
                                            <th className="px-8 py-4">Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {staff.map(s => (
                                            <tr key={s._id} className="hover:bg-slate-50/50 transition-colors">
                                                <td className="px-8 py-4 font-bold text-slate-900">{s.name}</td>
                                                <td className="px-8 py-4 text-slate-500">{s.email}</td>
                                                <td className="px-8 py-4">
                                                    <span className="px-3 py-1 bg-primary/5 text-primary text-xs font-bold rounded-full">
                                                        {s.departmentId?.name || "Unassigned"}
                                                    </span>
                                                </td>
                                                <td className="px-8 py-4">
                                                    <span className={`px-3 py-1 text-xs font-bold rounded-full ${s.isAvailable !== false ? 'bg-emerald-50 text-emerald-600' : 'bg-red-50 text-red-500'}`}>
                                                        {s.isAvailable !== false ? 'Available' : 'On Leave'}
                                                    </span>
                                                </td>
                                                <td className="px-8 py-4">
                                                    <div className="flex items-center gap-2">
                                                        <button
                                                            onClick={() => openEditStaffModal(s)}
                                                            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-blue-600 transition-colors"
                                                            title="Edit Staff"
                                                        >
                                                            <Edit className="w-4 h-4" />
                                                        </button>
                                                        <button
                                                            onClick={() => handleDeleteStaff(s)}
                                                            className="p-2 rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-600 transition-colors"
                                                            title="Remove Staff"
                                                        >
                                                            <Trash2 className="w-4 h-4" />
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}

                        {activeTab === 'settings' && (
                            <div className="grid lg:grid-cols-2 gap-8">
                                {/* Hospital Information */}
                                <div className="bg-white p-8 rounded-[2.5rem] border border-slate-100 shadow-sm">
                                    <h3 className="text-xl font-bold text-slate-900 mb-6 flex items-center gap-2">
                                        <Hospital className="w-5 h-5 text-primary" />
                                        Hospital Information
                                    </h3>
                                    <div className="space-y-4">
                                        <div>
                                            <label className="text-sm font-semibold text-slate-700 block mb-2">Hospital Name</label>
                                            <input 
                                                type="text" 
                                                placeholder="e.g., City General Hospital" 
                                                className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                                                value={systemConfig.hospitalName}
                                                onChange={(e) => handleConfigChange('hospitalName', e.target.value)}
                                            />
                                        </div>
                                        <div>
                                            <label className="text-sm font-semibold text-slate-700 block mb-2">Contact Email</label>
                                            <input 
                                                type="email" 
                                                placeholder="contact@hospital.com" 
                                                className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                                                value={systemConfig.email}
                                                onChange={(e) => handleConfigChange('email', e.target.value)}
                                            />
                                        </div>
                                        <div>
                                            <label className="text-sm font-semibold text-slate-700 block mb-2">Phone Number</label>
                                            <input 
                                                type="tel" 
                                                placeholder="+1-XXX-XXX-XXXX" 
                                                className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                                                value={systemConfig.phone}
                                                onChange={(e) => handleConfigChange('phone', e.target.value)}
                                            />
                                        </div>
                                        <div>
                                            <label className="text-sm font-semibold text-slate-700 block mb-2">Address</label>
                                            <textarea 
                                                placeholder="Hospital address" 
                                                className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm h-20"
                                                value={systemConfig.address}
                                                onChange={(e) => handleConfigChange('address', e.target.value)}
                                            />
                                        </div>
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                            <div>
                                                <label className="text-sm font-semibold text-slate-700 block mb-2">Latitude</label>
                                                <input 
                                                    type="number" 
                                                    step="any"
                                                    placeholder="37.7749" 
                                                    className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                                                    value={systemConfig.latitude ?? ''}
                                                    onChange={(e) => handleConfigChange('latitude', e.target.value === '' ? '' : Number(e.target.value))}
                                                />
                                            </div>
                                            <div>
                                                <label className="text-sm font-semibold text-slate-700 block mb-2">Longitude</label>
                                                <input 
                                                    type="number" 
                                                    step="any"
                                                    placeholder="-122.4194" 
                                                    className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                                                    value={systemConfig.longitude ?? ''}
                                                    onChange={(e) => handleConfigChange('longitude', e.target.value === '' ? '' : Number(e.target.value))}
                                                />
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                {/* Queue Settings */}
                                <div className="bg-white p-8 rounded-[2.5rem] border border-slate-100 shadow-sm">
                                    <h3 className="text-xl font-bold text-slate-900 mb-6 flex items-center gap-2">
                                        <Settings className="w-5 h-5 text-secondary" />
                                        Queue Settings
                                    </h3>
                                    <div className="space-y-4">
                                        <div>
                                            <label className="text-sm font-semibold text-slate-700 block mb-2">Token Prefix</label>
                                            <input 
                                                type="text" 
                                                placeholder="e.g., Q-" 
                                                className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm" 
                                                maxLength="5"
                                                value={systemConfig.tokenPrefix}
                                                onChange={(e) => handleConfigChange('tokenPrefix', e.target.value.toUpperCase())}
                                            />
                                        </div>
                                        <div>
                                            <label className="text-sm font-semibold text-slate-700 block mb-2">Max Queue Size</label>
                                            <input 
                                                type="number" 
                                                placeholder="e.g., 50" 
                                                className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm" 
                                                min="1"
                                                value={systemConfig.maxQueueSize}
                                                onChange={(e) => handleConfigChange('maxQueueSize', parseInt(e.target.value) || 0)}
                                            />
                                        </div>
                                        <div>
                                            <label className="text-sm font-semibold text-slate-700 block mb-2">Token Timeout (minutes)</label>
                                            <input 
                                                type="number" 
                                                placeholder="e.g., 30" 
                                                className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm" 
                                                min="1"
                                                value={systemConfig.tokenTimeoutMins}
                                                onChange={(e) => handleConfigChange('tokenTimeoutMins', parseInt(e.target.value) || 0)}
                                            />
                                        </div>
                                        <div>
                                            <label className="text-sm font-semibold text-slate-700 block mb-2">Avg Consultation Time (mins)</label>
                                            <input 
                                                type="number" 
                                                placeholder="e.g., 15" 
                                                className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm" 
                                                min="1"
                                                value={systemConfig.avgConsultationTime}
                                                onChange={(e) => handleConfigChange('avgConsultationTime', parseInt(e.target.value) || 0)}
                                            />
                                        </div>
                                    </div>
                                </div>

                                {/* Operating Hours */}
                                <div className="bg-white p-8 rounded-[2.5rem] border border-slate-100 shadow-sm lg:col-span-2">
                                    <h3 className="text-xl font-bold text-slate-900 mb-6 flex items-center gap-2">
                                        <Clock className="w-5 h-5 text-accent" />
                                        Operating Hours
                                    </h3>
                                    <div className="grid md:grid-cols-2 gap-6">
                                        <div className="space-y-4">
                                            <h4 className="font-semibold text-slate-700">Weekdays (Mon-Fri)</h4>
                                            <div>
                                                <label className="text-sm text-slate-600 block mb-2">Opening Time</label>
                                                <input 
                                                    type="time" 
                                                    className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                                                    value={systemConfig.weekdayOpen}
                                                    onChange={(e) => handleConfigChange('weekdayOpen', e.target.value)}
                                                />
                                            </div>
                                            <div>
                                                <label className="text-sm text-slate-600 block mb-2">Closing Time</label>
                                                <input 
                                                    type="time" 
                                                    className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                                                    value={systemConfig.weekdayClose}
                                                    onChange={(e) => handleConfigChange('weekdayClose', e.target.value)}
                                                />
                                            </div>
                                        </div>
                                        <div className="space-y-4">
                                            <h4 className="font-semibold text-slate-700">Weekends (Sat-Sun)</h4>
                                            <div>
                                                <label className="text-sm text-slate-600 block mb-2">Opening Time</label>
                                                <input 
                                                    type="time" 
                                                    className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                                                    value={systemConfig.weekendOpen}
                                                    onChange={(e) => handleConfigChange('weekendOpen', e.target.value)}
                                                />
                                            </div>
                                            <div>
                                                <label className="text-sm text-slate-600 block mb-2">Closing Time</label>
                                                <input 
                                                    type="time" 
                                                    className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                                                    value={systemConfig.weekendClose}
                                                    onChange={(e) => handleConfigChange('weekendClose', e.target.value)}
                                                />
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                {/* Save Button */}
                                <div className="lg:col-span-2 flex gap-4 pt-4">
                                    <button 
                                        onClick={handleResetConfig}
                                        className="flex-1 py-4 bg-slate-100 text-slate-600 font-bold rounded-2xl hover:bg-slate-200 transition-all"
                                    >
                                        Reset
                                    </button>
                                    <button 
                                        onClick={handleSaveConfig}
                                        disabled={configLoading}
                                        className="flex-1 py-4 bg-primary text-white font-bold rounded-2xl hover:bg-emerald-700 transition-all shadow-lg shadow-primary/20 disabled:opacity-50 flex items-center justify-center gap-2"
                                    >
                                        {configLoading ? <><Loader2 className="w-5 h-5 animate-spin" /> Saving...</> : 'Save Settings'}
                                    </button>
                                </div>
                            </div>
                        )}
                    </>
                )}
            </main>

            {/* Modals */}
            {showDeptModal && (
                <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-6">
                    <div className="bg-white w-full max-w-sm rounded-[2.5rem] p-8 shadow-2xl">
                        <h2 className="text-2xl font-bold mb-6">New Department</h2>
                        <form onSubmit={handleAddDept} className="space-y-4">
                            <input
                                required placeholder="Name (e.g. Cardiology)"
                                className="w-full p-4 bg-slate-50 border border-slate-200 rounded-2xl"
                                value={newDept.name} onChange={e => setNewDept({ ...newDept, name: e.target.value })}
                            />
                            <input
                                required placeholder="Code (e.g. CRD)"
                                className="w-full p-4 bg-slate-50 border border-slate-200 rounded-2xl"
                                value={newDept.code} onChange={e => setNewDept({ ...newDept, code: e.target.value.toUpperCase() })}
                            />
                            <textarea
                                placeholder="Description"
                                className="w-full p-4 bg-slate-50 border border-slate-200 rounded-2xl h-24"
                                value={newDept.description} onChange={e => setNewDept({ ...newDept, description: e.target.value })}
                            />
                            <div className="relative">
                                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 font-bold">Rs.</span>
                                <input
                                    required type="number" min="0" placeholder="Token Price"
                                    className="w-full p-4 pl-12 bg-slate-50 border border-slate-200 rounded-2xl"
                                    value={newDept.price} onChange={e => setNewDept({ ...newDept, price: Number(e.target.value) })}
                                />
                            </div>
                            <div className="flex gap-4 pt-4">
                                <button type="button" onClick={() => setShowDeptModal(false)} className="flex-1 py-4 text-slate-500 font-bold">Cancel</button>
                                <button type="submit" className="flex-1 py-4 bg-primary text-white font-bold rounded-2xl">Create</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {showStaffModal && (
                <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-6">
                    <div className="bg-white w-full max-w-sm rounded-[2.5rem] p-8 shadow-2xl">
                        <h2 className="text-2xl font-bold mb-6">Add New Staff</h2>
                        <form onSubmit={handleAddStaff} className="space-y-4">
                            <input
                                required placeholder="Full Name"
                                className="w-full p-4 bg-slate-50 border border-slate-200 rounded-2xl"
                                value={newStaff.name} onChange={e => setNewStaff({ ...newStaff, name: e.target.value })}
                            />
                            <input
                                required type="email" placeholder="Email Address"
                                className="w-full p-4 bg-slate-50 border border-slate-200 rounded-2xl"
                                value={newStaff.email} onChange={e => setNewStaff({ ...newStaff, email: e.target.value })}
                            />
                            <input
                                required type="password" placeholder="Login Password"
                                className="w-full p-4 bg-slate-50 border border-slate-200 rounded-2xl"
                                value={newStaff.password} onChange={e => setNewStaff({ ...newStaff, password: e.target.value })}
                            />
                            <select
                                required className="w-full p-4 bg-slate-50 border border-slate-200 rounded-2xl"
                                value={newStaff.departmentId} onChange={e => setNewStaff({ ...newStaff, departmentId: e.target.value })}
                            >
                                <option value="">Select Department</option>
                                {departments.map(d => <option key={d._id} value={d._id}>{d.name}</option>)}
                            </select>
                            <div className="flex gap-4 pt-4">
                                <button type="button" onClick={() => setShowStaffModal(false)} className="flex-1 py-4 text-slate-500 font-bold">Cancel</button>
                                <button type="submit" className="flex-1 py-4 bg-primary text-white font-bold rounded-2xl">Register</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {showEditDeptModal && (
                <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-6">
                    <div className="bg-white w-full max-w-sm rounded-[2.5rem] p-8 shadow-2xl">
                        <h2 className="text-2xl font-bold mb-6">Edit Department</h2>
                        <form onSubmit={handleUpdateDepartment} className="space-y-4">
                            <input
                                required
                                placeholder="Department Name"
                                className="w-full p-4 bg-slate-50 border border-slate-200 rounded-2xl"
                                value={editDept.name}
                                onChange={e => setEditDept({ ...editDept, name: e.target.value })}
                            />
                            <input
                                required
                                placeholder="Code"
                                className="w-full p-4 bg-slate-50 border border-slate-200 rounded-2xl"
                                value={editDept.code}
                                onChange={e => setEditDept({ ...editDept, code: e.target.value.toUpperCase() })}
                            />
                            <textarea
                                placeholder="Description"
                                className="w-full p-4 bg-slate-50 border border-slate-200 rounded-2xl h-24"
                                value={editDept.description}
                                onChange={e => setEditDept({ ...editDept, description: e.target.value })}
                            />
                            <div className="relative">
                                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 font-bold">Rs.</span>
                                <input
                                    required
                                    type="number"
                                    min="0"
                                    className="w-full p-4 pl-12 bg-slate-50 border border-slate-200 rounded-2xl"
                                    value={editDept.price}
                                    onChange={e => setEditDept({ ...editDept, price: Number(e.target.value) })}
                                />
                            </div>
                            <div className="flex gap-4 pt-4">
                                <button type="button" onClick={() => setShowEditDeptModal(false)} className="flex-1 py-4 text-slate-500 font-bold">Cancel</button>
                                <button type="submit" className="flex-1 py-4 bg-primary text-white font-bold rounded-2xl">Save</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {showEditStaffModal && (
                <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-6">
                    <div className="bg-white w-full max-w-sm rounded-[2.5rem] p-8 shadow-2xl">
                        <h2 className="text-2xl font-bold mb-1">Edit Staff</h2>
                        <p className="text-sm text-slate-500 mb-6">Email changes are disabled.</p>
                        <form onSubmit={handleUpdateStaff} className="space-y-4">
                            <input
                                required
                                placeholder="Full Name"
                                className="w-full p-4 bg-slate-50 border border-slate-200 rounded-2xl"
                                value={editStaff.name}
                                onChange={e => setEditStaff({ ...editStaff, name: e.target.value })}
                            />
                            <select
                                className="w-full p-4 bg-slate-50 border border-slate-200 rounded-2xl"
                                value={editStaff.departmentId}
                                onChange={e => setEditStaff({ ...editStaff, departmentId: e.target.value })}
                            >
                                <option value="">Unassigned</option>
                                {departments.map(d => <option key={d._id} value={d._id}>{d.name}</option>)}
                            </select>
                            <input
                                placeholder="Phone (optional)"
                                className="w-full p-4 bg-slate-50 border border-slate-200 rounded-2xl"
                                value={editStaff.phone}
                                onChange={e => setEditStaff({ ...editStaff, phone: e.target.value })}
                            />
                            <select
                                className="w-full p-4 bg-slate-50 border border-slate-200 rounded-2xl"
                                value={editStaff.isAvailable ? 'available' : 'leave'}
                                onChange={e => setEditStaff({ ...editStaff, isAvailable: e.target.value === 'available' })}
                            >
                                <option value="available">Available</option>
                                <option value="leave">On Leave</option>
                            </select>
                            <div className="flex gap-4 pt-4">
                                <button type="button" onClick={() => setShowEditStaffModal(false)} className="flex-1 py-4 text-slate-500 font-bold">Cancel</button>
                                <button type="submit" className="flex-1 py-4 bg-primary text-white font-bold rounded-2xl">Save</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

export default AdminDashboard;
