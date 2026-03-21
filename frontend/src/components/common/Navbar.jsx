import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, Menu, X } from 'lucide-react';

const Navbar = ({ showAuthButtons = true }) => {
    const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

    return (
        <header className="bg-white border-b border-slate-200">
            <nav className="container mx-auto px-6 py-4 flex justify-between items-center">
                <Link to="/" className="flex items-center gap-2">
                    <Activity className="text-primary w-8 h-8" />
                    <span className="text-2xl font-bold bg-linear-to-r from-primary to-secondary bg-clip-text text-transparent italic">
                        QueueEase
                    </span>
                </Link>
                <div className="hidden md:flex items-center gap-6">
                    <Link to="/about" className="text-slate-600 hover:text-primary transition-colors font-medium">
                        About Us
                    </Link>
                    <Link to="/contact" className="text-slate-600 hover:text-primary transition-colors font-medium">
                        Contact Us
                    </Link>
                    {showAuthButtons && (
                        <>
                            <Link to="/login" className="px-4 py-2 text-slate-600 hover:text-primary transition-colors font-medium">
                                Login
                            </Link>
                            <Link to="/staff-login" className="px-4 py-2 text-slate-600 hover:text-blue-600 transition-colors font-medium">
                                Staff Login
                            </Link>
                            <Link to="/register" className="px-6 py-2 bg-primary text-white rounded-lg hover:bg-emerald-700 transition-colors shadow-lg shadow-primary/20 font-bold">
                                Get Started
                            </Link>
                        </>
                    )}
                </div>
                <button
                    type="button"
                    onClick={() => setIsMobileMenuOpen(true)}
                    className="md:hidden p-2 rounded-lg border border-slate-200 text-slate-700 hover:text-primary hover:border-primary/30 transition-colors"
                    aria-label="Open menu"
                >
                    <Menu className="w-6 h-6" />
                </button>
            </nav>

            {isMobileMenuOpen && (
                <>
                    <div
                        className="md:hidden fixed inset-0 bg-slate-900/40 z-40"
                        onClick={() => setIsMobileMenuOpen(false)}
                    />
                    <aside className="md:hidden fixed top-0 right-0 h-full w-72 max-w-[85vw] bg-white z-50 shadow-2xl border-l border-slate-200 p-5">
                        <div className="flex items-center justify-between mb-8">
                            <div className="flex items-center gap-2">
                                <Activity className="text-primary w-6 h-6" />
                                <span className="text-xl font-bold bg-linear-to-r from-primary to-secondary bg-clip-text text-transparent italic">
                                    QueueEase
                                </span>
                            </div>
                            <button
                                type="button"
                                onClick={() => setIsMobileMenuOpen(false)}
                                className="p-2 rounded-lg border border-slate-200 text-slate-700 hover:text-primary hover:border-primary/30 transition-colors"
                                aria-label="Close menu"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <div className="flex flex-col gap-3">
                            <Link
                                to="/about"
                                className="px-3 py-2 rounded-lg text-slate-700 hover:bg-slate-50 hover:text-primary transition-colors font-medium"
                                onClick={() => setIsMobileMenuOpen(false)}
                            >
                                About Us
                            </Link>
                            <Link
                                to="/contact"
                                className="px-3 py-2 rounded-lg text-slate-700 hover:bg-slate-50 hover:text-primary transition-colors font-medium"
                                onClick={() => setIsMobileMenuOpen(false)}
                            >
                                Contact Us
                            </Link>

                            {showAuthButtons && (
                                <>
                                    <Link
                                        to="/login"
                                        className="px-3 py-2 rounded-lg text-slate-700 hover:bg-slate-50 hover:text-primary transition-colors font-medium"
                                        onClick={() => setIsMobileMenuOpen(false)}
                                    >
                                        Login
                                    </Link>
                                    <Link
                                        to="/staff-login"
                                        className="px-3 py-2 rounded-lg text-slate-700 hover:bg-slate-50 hover:text-blue-600 transition-colors font-medium"
                                        onClick={() => setIsMobileMenuOpen(false)}
                                    >
                                        Staff Login
                                    </Link>
                                    <Link
                                        to="/register"
                                        className="mt-2 px-4 py-3 bg-primary text-white text-center rounded-lg hover:bg-emerald-700 transition-colors shadow-lg shadow-primary/20 font-bold"
                                        onClick={() => setIsMobileMenuOpen(false)}
                                    >
                                        Get Started
                                    </Link>
                                </>
                            )}
                        </div>
                    </aside>
                </>
            )}
        </header>
    );
};

export default Navbar;
