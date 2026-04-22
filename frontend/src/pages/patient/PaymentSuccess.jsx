import React, { useEffect, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { verifyPayment } from '../../services/api';
import { Loader2, CheckCircle2, XCircle, ArrowRight, Activity } from 'lucide-react';

const PaymentSuccess = () => {
    const [searchParams] = useSearchParams();
    const navigate = useNavigate();
    const [status, setStatus] = useState('verifying'); // verifying | success | error
    const [message, setMessage] = useState('Verifying your payment...');
    const [tokenData, setTokenData] = useState(null);

    useEffect(() => {
        const verify = async () => {
            const pidx = searchParams.get('pidx');
            const departmentId = searchParams.get('departmentId');
            const doctorId = searchParams.get('doctorId');

            if (!pidx) {
                setStatus('error');
                setMessage('Invalid payment link. No payment reference found.');
                return;
            }

            try {
                const { data } = await verifyPayment(pidx, departmentId, doctorId);

                if (data.success) {
                    setStatus('success');
                    setMessage(data.message || 'Payment verified! Your token is ready.');
                    setTokenData(data.token);
                } else {
                    setStatus('error');
                    setMessage(data.message || 'Payment could not be verified.');
                }
            } catch (err) {
                setStatus('error');
                setMessage(err.response?.data?.message || 'Payment verification failed. Please contact support.');
            }
        };

        verify();
    }, [searchParams]);

    return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
            <div className="w-full max-w-md">
                {/* Logo */}
                <div className="flex items-center justify-center gap-2 mb-8">
                    <Activity className="text-primary w-7 h-7" />
                    <span className="text-2xl font-bold italic text-slate-900">QueueEase</span>
                </div>

                <div className="bg-white rounded-[2.5rem] shadow-xl border border-slate-100 overflow-hidden">
                    {/* Status Header */}
                    <div className={`p-8 text-center ${
                        status === 'verifying' ? 'bg-gradient-to-br from-blue-500 to-blue-600' :
                        status === 'success' ? 'bg-gradient-to-br from-emerald-500 to-emerald-600' :
                        'bg-gradient-to-br from-red-500 to-red-600'
                    }`}>
                        {status === 'verifying' && (
                            <Loader2 className="w-16 h-16 text-white mx-auto animate-spin" />
                        )}
                        {status === 'success' && (
                            <CheckCircle2 className="w-16 h-16 text-white mx-auto" />
                        )}
                        {status === 'error' && (
                            <XCircle className="w-16 h-16 text-white mx-auto" />
                        )}
                        <h2 className="text-xl font-bold text-white mt-4">
                            {status === 'verifying' && 'Processing Payment'}
                            {status === 'success' && 'Payment Successful!'}
                            {status === 'error' && 'Payment Failed'}
                        </h2>
                        <p className="text-white/80 text-sm mt-2">{message}</p>
                    </div>

                    {/* Token Details */}
                    <div className="p-8">
                        {status === 'success' && tokenData && (
                            <div className="space-y-6">
                                {/* Token Number Card */}
                                <div className="bg-slate-50 rounded-2xl p-6 text-center border-2 border-dashed border-slate-200">
                                    <p className="text-[10px] text-slate-400 uppercase tracking-[3px] font-bold mb-2">Your Token Number</p>
                                    <h1 className="text-5xl font-black text-slate-900 tracking-wider">
                                        #{tokenData.displayNumber || tokenData.tokenNumber}
                                    </h1>
                                </div>

                                {/* Details */}
                                <div className="space-y-3">
                                    <div className="flex justify-between items-center py-3 border-b border-slate-100">
                                        <span className="text-sm text-slate-400">Department</span>
                                        <span className="text-sm font-bold text-slate-900">{tokenData.department?.name || 'N/A'}</span>
                                    </div>
                                    <div className="flex justify-between items-center py-3 border-b border-slate-100">
                                        <span className="text-sm text-slate-400">Doctor</span>
                                        <span className="text-sm font-bold text-slate-900">Dr. {tokenData.doctor?.name || 'Assigned Doctor'}</span>
                                    </div>
                                    <div className="flex justify-between items-center py-3 border-b border-slate-100">
                                        <span className="text-sm text-slate-400">Doctor Stats</span>
                                        <span className="text-sm font-bold text-emerald-600 bg-emerald-50 px-3 py-1 rounded-full">
                                            {tokenData.doctor?.patientsServed || 0} patients served
                                        </span>
                                    </div>
                                    <div className="flex justify-between items-center py-3 border-b border-slate-100">
                                        <span className="text-sm text-slate-400">Date</span>
                                        <span className="text-sm font-bold text-slate-900">{tokenData.date}</span>
                                    </div>
                                    <div className="flex justify-between items-center py-3 border-b border-slate-100">
                                        <span className="text-sm text-slate-400">Payment</span>
                                        <span className="text-sm font-bold text-emerald-600 bg-emerald-50 px-3 py-1 rounded-full">Rs. {tokenData.department?.price || 450} ✓ Paid</span>
                                    </div>
                                    <div className="flex justify-between items-center py-3">
                                        <span className="text-sm text-slate-400">Status</span>
                                        <span className="text-sm font-bold text-blue-600 bg-blue-50 px-3 py-1 rounded-full">Waiting</span>
                                    </div>
                                </div>

                                {/* Actions */}
                                <div className="space-y-3 pt-4">
                                    <button
                                        onClick={() => navigate(`/queue/${tokenData._id}`)}
                                        className="w-full py-4 bg-primary text-white font-bold rounded-2xl hover:bg-emerald-700 transition-all flex items-center justify-center gap-2 shadow-lg shadow-primary/20 active:scale-[0.98]"
                                    >
                                        View Live Queue
                                        <ArrowRight className="w-5 h-5" />
                                    </button>
                                    <button
                                        onClick={() => navigate('/my-queues')}
                                        className="w-full py-4 bg-slate-100 text-slate-600 font-bold rounded-2xl hover:bg-slate-200 transition-all"
                                    >
                                        Go to My Queues
                                    </button>
                                </div>
                            </div>
                        )}

                        {status === 'error' && (
                            <div className="space-y-4">
                                <button
                                    onClick={() => navigate('/dashboard')}
                                    className="w-full py-4 bg-slate-900 text-white font-bold rounded-2xl hover:bg-slate-800 transition-all"
                                >
                                    Back to Dashboard
                                </button>
                                <p className="text-center text-slate-400 text-xs">
                                    If you were charged, please contact support with your payment reference.
                                </p>
                            </div>
                        )}

                        {status === 'verifying' && (
                            <div className="text-center py-6">
                                <p className="text-slate-400 text-sm animate-pulse">
                                    Please wait while we confirm your payment with Khalti...
                                </p>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default PaymentSuccess;
