import React, { useState, useRef, useEffect } from 'react';
import { Send, Bot, User, ArrowLeft, Sparkles, Loader2, Zap } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';

const AIChat = () => {
    const navigate = useNavigate();
    const [messages, setMessages] = useState([
        { id: 1, text: "Hello! I'm your QueueEase assistant powered by AI. I can help you by analyzing text, detecting sentiment, summarizing feedback, and more. Try asking me anything!", sender: 'bot' }
    ]);
    const [inputText, setInputText] = useState('');
    const [isTyping, setIsTyping] = useState(false);
    const [error, setError] = useState(null);
    const [selectedTask, setSelectedTask] = useState('general');
    const messagesEndRef = useRef(null);

    const scrollToBottom = () => {
        messagesEndRef.current?.scrollIntoView({ behaavior: "smooth" });
    };

    useEffect(() => {
        scrollToBottom();
    }, [messages]);

    const nlpTasks = [
        { id: 'general', label: 'General Help' },
        { id: 'sentiment', label: 'Sentiment Analysis' },
        { id: 'summarize', label: 'Summarize Text' },
        { id: 'ner', label: 'Extract Info' },
        { id: 'classify', label: 'Categorize' },
    ];

    const handleSendGeneral = async () => {
        // For general chat, provide keyword-based helpful responses
        const msg = inputText.toLowerCase();
        let botResponse = "I'm here to help! Try asking about wait times, departments, or using the app features.";

        if (msg.includes('wait')) botResponse = "The average wait time varies by department. General Medicine: 20 mins, Cardiology: 45 mins, Orthopedics: 30 mins. You can check real-time updates in the app.";
        else if (msg.includes('cardiology')) botResponse = "Cardiology is located on the 2nd floor. Current wait time: ~45 minutes. You can generate a token from your dashboard.";
        else if (msg.includes('department')) botResponse = "We have several departments: General Medicine, Cardiology, Orthopedics, Pediatrics, and more. Each has different wait times.";
        else if (msg.includes('token')) botResponse = "You can generate a queue token from your Patient Dashboard. Select a department and join the queue. You'll see your position and estimated wait time.";
        else if (msg.includes('hello') || msg.includes('hi')) botResponse = "Hello! How can I assist you with your hospital visit today?";

        setMessages(prev => [...prev, { id: Date.now() + 1, text: botResponse, sender: 'bot' }]);
    };

    const handleSendSentiment = async () => {
        try {
            const response = await axios.post(
                `${import.meta.env.VITE_API_URL || 'http://localhost:5000'}/api/nlp/sentiment`,
                { text: inputText.trim() }
            );

            if (response.data && response.data.data) {
                const { sentiment } = response.data.data;
                const botResponse = `Sentiment Analysis:\n${sentiment.label} (${(sentiment.score * 100).toFixed(2)}% confidence)\n\nYour text expresses a ${sentiment.label.toLowerCase()} sentiment.`;
                setMessages(prev => [...prev, { id: Date.now() + 1, text: botResponse, sender: 'bot' }]);
            }
        } catch (err) {
            console.error('API Error:', err);
            const errorMessage = err.response?.data?.message || "Failed to analyze sentiment. Please try again.";
            setMessages(prev => [...prev, { id: Date.now() + 1, text: `Error: ${errorMessage}`, sender: 'bot' }]);
        }
    };

    const handleSendSummarize = async () => {
        try {
            if (inputText.length < 100) {
                setMessages(prev => [...prev, { id: Date.now() + 1, text: "Please provide at least 100 characters of text to summarize.", sender: 'bot' }]);
                return;
            }

            const response = await axios.post(
                `${import.meta.env.VITE_API_URL || 'http://localhost:5000'}/api/nlp/summarize`,
                { text: inputText.trim(), max_length: 150, min_length: 50 }
            );

            if (response.data && response.data.data) {
                const { summary } = response.data.data;
                const botResponse = `Summary:\n${summary}`;
                setMessages(prev => [...prev, { id: Date.now() + 1, text: botResponse, sender: 'bot' }]);
            }
        } catch (err) {
            console.error('API Error:', err);
            const errorMessage = err.response?.data?.message || "Failed to summarize text. Please try again.";
            setMessages(prev => [...prev, { id: Date.now() + 1, text: `Error: ${errorMessage}`, sender: 'bot' }]);
        }
    };

    const handleSendNER = async () => {
        try {
            const response = await axios.post(
                `${import.meta.env.VITE_API_URL || 'http://localhost:5000'}/api/nlp/ner`,
                { text: inputText.trim() }
            );

            if (response.data && response.data.data) {
                const { entities } = response.data.data;
                let botResponse = "Extracted Information:\n";
                if (entities.length === 0) {
                    botResponse += "No specific entities found in the text.";
                } else {
                    entities.forEach(ent => {
                        botResponse += `• ${ent.word} (${ent.entity_group})\n`;
                    });
                }
                setMessages(prev => [...prev, { id: Date.now() + 1, text: botResponse, sender: 'bot' }]);
            }
        } catch (err) {
            console.error('API Error:', err);
            const errorMessage = err.response?.data?.message || "Failed to extract information. Please try again.";
            setMessages(prev => [...prev, { id: Date.now() + 1, text: `Error: ${errorMessage}`, sender: 'bot' }]);
        }
    };

    const handleSendClassify = async () => {
        try {
            const labels = ["Positive Feedback", "Negative Feedback", "Suggestion"];
            const response = await axios.post(
                `${import.meta.env.VITE_API_URL || 'http://localhost:5000'}/api/nlp/classify`,
                { text: inputText.trim(), labels }
            );

            if (response.data && response.data.data) {
                const { labels: resultLabels, scores } = response.data.data;
                let botResponse = "Classification Results:\n";
                resultLabels.forEach((label, idx) => {
                    botResponse += `• ${label}: ${(scores[idx] * 100).toFixed(2)}%\n`;
                });
                setMessages(prev => [...prev, { id: Date.now() + 1, text: botResponse, sender: 'bot' }]);
            }
        } catch (err) {
            console.error('API Error:', err);
            const errorMessage = err.response?.data?.message || "Failed to classify text. Please try again.";
            setMessages(prev => [...prev, { id: Date.now() + 1, text: `Error: ${errorMessage}`, sender: 'bot' }]);
        }
    };

    const handleSend = async () => {
        if (!inputText.trim()) return;

        const userMessage = { id: Date.now(), text: inputText, sender: 'user' };
        setMessages(prev => [...prev, userMessage]);
        setInputText('');
        setIsTyping(true);
        setError(null);

        try {
            switch (selectedTask) {
                case 'sentiment':
                    handleSendSentiment();
                    break;
                case 'summarize':
                    handleSendSummarize();
                    break;
                case 'ner':
                    handleSendNER();
                    break;
                case 'classify':
                    handleSendClassify();
                    break;
                default:
                    handleSendGeneral();
            }
        } catch (err) {
            console.error('Error:', err);
        } finally {
            setIsTyping(false);
        }
    };

    return (
        <div className="min-h-screen bg-white flex flex-col">
            <header className="p-4 border-b border-slate-100 flex items-center justify-between">
                <div className="flex items-center gap-4">
                    <button onClick={() => navigate(-1)} className="p-2 hover:bg-slate-50 rounded-full transition-all">
                        <ArrowLeft className="w-5 h-5 text-slate-500" />
                    </button>
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-primary/10 text-primary rounded-xl flex items-center justify-center">
                            <Zap className="w-6 h-6" />
                        </div>
                        <div>
                            <div className="font-bold text-slate-900 flex items-center gap-1">
                                QueueEase AI Assistant
                                <Sparkles className="w-3 h-3 text-accent fill-accent" />
                            </div>
                            <div className="text-xs text-emerald-500 font-bold uppercase tracking-tighter">Free Local AI</div>
                        </div>
                    </div>
                </div>
            </header>

            <div className="bg-slate-50 border-b border-slate-200 px-6 py-4 overflow-x-auto">
                <div className="flex gap-2 max-w-4xl mx-auto">
                    {nlpTasks.map(task => (
                        <button
                            key={task.id}
                            onClick={() => setSelectedTask(task.id)}
                            className={`px-4 py-2 rounded-lg whitespace-nowrap font-medium transition-all flex items-center gap-2 ${
                                selectedTask === task.id
                                    ? 'bg-primary text-white shadow-lg shadow-primary/20'
                                    : 'bg-white text-slate-700 border border-slate-200 hover:border-primary'
                            }`}
                        >
                            {task.label}
                        </button>
                    ))}
                </div>
            </div>

            <main className="flex-1 overflow-y-auto p-6 space-y-6">
                {messages.map((msg) => (
                    <div key={msg.id} className={`flex gap-4 max-w-2xl ${msg.sender === 'user' ? 'ml-auto flex-row-reverse' : ''}`}>
                        <div className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 mt-1 ${msg.sender === 'user' ? 'bg-slate-100 text-slate-500' : 'bg-primary/10 text-primary'}`}>
                            {msg.sender === 'user' ? <User className="w-5 h-5" /> : <Bot className="w-5 h-5" />}
                        </div>
                        <div className={`p-4 rounded-2xl leading-relaxed ${msg.sender === 'user'
                                ? 'bg-primary text-white rounded-tr-none shadow-lg shadow-primary/20'
                                : 'bg-slate-50 text-slate-700 rounded-tl-none border border-slate-100'
                            }`}>
                            {msg.text}
                        </div>
                    </div>
                ))}
                {isTyping && (
                    <div className="flex gap-4 max-w-2xl">
                        <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center flex-shrink-0 mt-1">
                            <Bot className="w-5 h-5 text-primary animate-bounce" />
                        </div>
                        <div className="bg-slate-50 p-4 rounded-2xl rounded-tl-none flex items-center gap-1 border border-slate-100">
                            <span className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-bounce"></span>
                            <span className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-bounce delay-75"></span>
                            <span className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-bounce delay-150"></span>
                        </div>
                    </div>
                )}
                <div ref={messagesEndRef} />
            </main>

            <footer className="p-6 border-t border-slate-100 bg-slate-50/50">
                <div className="max-w-4xl mx-auto mb-3">
                    <p className="text-xs text-slate-600">
                        <strong>Current Mode:</strong> {nlpTasks.find(t => t.id === selectedTask)?.label}
                    </p>
                </div>
                <form
                    onSubmit={(e) => { e.preventDefault(); handleSend(); }}
                    className="max-w-4xl mx-auto flex gap-4"
                >
                    <input
                        type="text"
                        value={inputText}
                        onChange={(e) => setInputText(e.target.value)}
                        className="flex-1 bg-white border border-slate-200 rounded-2xl px-6 py-4 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all text-slate-700 font-medium"
                        placeholder={selectedTask === 'general' ? "Ask about departments, wait times, or app features..." : "Enter text to analyze..."}
                    />
                    <button
                        type="submit"
                        disabled={!inputText.trim()}
                        className="p-4 bg-primary text-white rounded-2xl hover:bg-emerald-700 transition-all shadow-lg shadow-primary/20 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        <Send className="w-6 h-6" />
                    </button>
                </form>
            </footer>
        </div>
    );
};

export default AIChat;
