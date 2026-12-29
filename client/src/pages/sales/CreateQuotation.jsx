import { useCallback, useState, useEffect } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import QuotationForm from '../../components/Sales/QuotationForm';
import { salesService } from '../../services/salesService';
import Loader from '../../components/common/Loader';
import { toast } from '../../utils/toast';

const CreateQuotation = () => {
    const navigate = useNavigate();
    const { id } = useParams(); // For edit mode
    const [searchParams] = useSearchParams();
    const location = useLocation();
    const initialClientId = searchParams.get('clientId') || location.state?.client?._id || location.state?.clientId || '';
    const [quotation, setQuotation] = useState(null);
    const [loading, setLoading] = useState(!!id); // Load if ID exists

    const fetchQuotation = useCallback(async () => {
        try {
            setLoading(true);
            const res = await salesService.getQuotation(id);
            if (res.data.success) {
                setQuotation(res.data.data);
            } else {
                toast.error('Failed to fetch quotation.');
                navigate('/sales/proposals?tab=quotations'); // Redirect to list
            }
        } catch (error) {
            console.error('Error fetching quotation:', error);
            toast.error('Error loading quotation.');
            navigate('/sales/proposals?tab=quotations');
        } finally {
            setLoading(false);
        }
    }, [id, navigate]);

    useEffect(() => {
        if (id) {
            fetchQuotation();
        }
    }, [fetchQuotation, id]);

    const handleSubmit = async (data) => {
        try {
            if (id) {
                const res = await salesService.updateQuotation(id, data);
                if (res.data.success) {
                    toast.success('Quotation updated successfully.');
                    navigate('/sales/proposals?tab=quotations');
                }
            } else {
                const res = await salesService.createQuotation(data);
                if (res.data.success) {
                    toast.success('Quotation created successfully.');
                    navigate('/sales/proposals?tab=quotations');
                }
            }
        } catch (error) {
            console.error('Error saving quotation:', error);
            const msg = error.response?.data?.message || 'Failed to save quotation. Please try again.';
            toast.error(msg);
            throw error;
        }
    };

    if (loading) return <div className="page-container"><Loader /></div>;

    return (
        <div className="page-container">
            <QuotationForm
                quotation={quotation}
                initialClientId={initialClientId}
                onSubmit={handleSubmit}
                onCancel={() => navigate('/sales/proposals?tab=quotations')}
            />
        </div>
    );
};

export default CreateQuotation;
