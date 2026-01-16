import { useState, useEffect, useRef } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import {
  Box,
  Typography,
  Paper,
  TextField,
  Button,
  IconButton,
  CircularProgress,
  Divider,
  Alert,
  Snackbar,
  Tooltip
} from '@mui/material';
import { Mic, Volume2, Copy, History, RotateCcw } from 'lucide-react';
import translationService from '../services/translationService';

declare global {
  interface Window {
    SpeechRecognition: typeof SpeechRecognition;
    webkitSpeechRecognition: typeof SpeechRecognition;
  }
}

const Home = () => {
  const [sourceText, setSourceText] = useState('');
  const [translatedText, setTranslatedText] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copySuccess, setCopySuccess] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [voicesLoaded, setVoicesLoaded] = useState(false);
  
  const sourceTextRef = useRef<HTMLTextAreaElement>(null);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const recognition = SpeechRecognition ? new SpeechRecognition() : null;

  // Load available voices with better handling
  useEffect(() => {
    let mounted = true;
    let retryCount = 0;
    const maxRetries = 3;

    const loadVoices = () => {
      const voices = window.speechSynthesis.getVoices();
      if (voices.length > 0 && mounted) {
        setVoicesLoaded(true);
        console.log('Voices loaded:', voices);
      } else if (retryCount < maxRetries) {
        retryCount++;
        setTimeout(loadVoices, 1000);
      } else if (mounted) {
        console.warn('Failed to load voices after retries');
        setError('Speech synthesis not available');
      }
    };

    // Some browsers need this event
    window.speechSynthesis.onvoiceschanged = loadVoices;

    // Initial load attempt
    loadVoices();

    return () => {
      mounted = false;
      window.speechSynthesis.onvoiceschanged = null;
      if (utteranceRef.current) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  // Speech recognition setup
  useEffect(() => {
    if (recognition) {
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = 'en-US';
      
      recognition.onresult = (event) => {
        const transcript = Array.from(event.results)
          .map(result => result[0])
          .map(result => result.transcript)
          .join('');
        setSourceText(transcript);
      };
      
      recognition.onend = () => setIsRecording(false);
      recognition.onerror = (event) => {
        console.error('Speech recognition error:', event);
        setError('An error occurred with speech recognition.');
        setIsRecording(false);
      };
    }
  }, [recognition]);

  const speakTranslatedText = () => {
    if (!translatedText) {
      setError('No text to speak');
      return;
    }
    
    if (!('speechSynthesis' in window)) {
      setError('Text-to-speech is not supported in your browser');
      return;
    }

    try {
      // Cancel any ongoing speech
      window.speechSynthesis.cancel();
      
      // Create new utterance
      const utterance = new SpeechSynthesisUtterance(translatedText);
      utteranceRef.current = utterance;
      
      // Set language (Telugu)
      utterance.lang = 'te-IN';
      
      // Get available voices
      const voices = window.speechSynthesis.getVoices();
      
      // Voice selection with better fallbacks
      const teluguVoice = voices.find(voice => 
        voice.lang === 'te-IN' || 
        voice.lang.startsWith('te-') ||
        voice.name.toLowerCase().includes('telugu')
      );
      
      const indianVoice = voices.find(voice => 
        voice.lang.includes('-IN') || 
        voice.name.toLowerCase().includes('india')
      );
      
      const defaultVoice = voices.find(voice => voice.default);

      if (teluguVoice) {
        utterance.voice = teluguVoice;
        console.log('Using Telugu voice:', teluguVoice);
      } else if (indianVoice) {
        utterance.voice = indianVoice;
        console.warn('Using Indian voice as fallback:', indianVoice);
      } else if (defaultVoice) {
        utterance.voice = defaultVoice;
        console.warn('Using default voice:', defaultVoice);
      } else if (voices.length > 0) {
        utterance.voice = voices[0];
        console.warn('Using first available voice:', voices[0]);
      } else {
        setError('No voices available for speech synthesis');
        return;
      }

      // Set utterance properties
      utterance.rate = 0.9; // Slightly slower for better comprehension
      utterance.pitch = 1.0;
      
      utterance.onstart = () => {
        setIsPlaying(true);
        console.log('Speech started');
      };
      
      utterance.onend = () => {
        setIsPlaying(false);
        utteranceRef.current = null;
        console.log('Speech ended');
      };
      
      utterance.onerror = (event) => {
        console.error('Speech synthesis error:', event);
        setError(`Speech error: ${event.error}`);
        setIsPlaying(false);
        utteranceRef.current = null;
      };
      
      window.speechSynthesis.speak(utterance);
      console.log('Attempting to speak with voice:', utterance.voice);
    } catch (err) {
      console.error('Error speaking:', err);
      setError('Failed to speak the text');
      setIsPlaying(false);
    }
  };

  const toggleSpeechRecognition = () => {
    if (!recognition) {
      setError('Speech recognition is not supported in your browser');
      return;
    }
    
    try {
      if (isRecording) {
        recognition.stop();
        setIsRecording(false);
      } else {
        setSourceText('');
        recognition.start();
        setIsRecording(true);
      }
    } catch (err) {
      console.error('Error toggling speech recognition:', err);
      setError('Failed to toggle speech recognition. Please try again.');
    }
  };

  const copyToClipboard = () => {
    navigator.clipboard.writeText(translatedText);
    setCopySuccess(true);
  };

  const handleCopySnackbarClose = () => {
    setCopySuccess(false);
  };

  const resetTranslation = () => {
    setSourceText('');
    setTranslatedText('');
    if (sourceTextRef.current) {
      sourceTextRef.current.focus();
    }
  };

  const handleTranslate = async () => {
    if (!sourceText.trim()) {
      setError('Please enter some text to translate');
      return;
    }
    
    setError(null);
    setLoading(true);
    
    try {
      const translatedText = await translationService.translate(sourceText);
      setTranslatedText(translatedText);
      await translationService.saveTranslation(sourceText, translatedText);
    } catch (err: any) {
      console.error('Translation error:', err);
      setError(err.response?.data?.message || 'Failed to translate. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Box className="slide-up">
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={3}>
        <Typography variant="h4" component="h1" fontWeight={700}>
          English to Telugu Translator
        </Typography>
        
        <Tooltip title="View Translation History">
          <Button
            component={RouterLink}
            to="/history"
            startIcon={<History size={20} />}
            variant="outlined"
            color="primary"
            sx={{ 
              borderRadius: 2,
              py: 1,
              px: { xs: 2, sm: 3 }
            }}
          >
            History
          </Button>
        </Tooltip>
      </Box>
      
      {error && (
        <Alert 
          severity="error" 
          sx={{ mb: 3, borderRadius: 2 }}
          onClose={() => setError(null)}
        >
          {error}
        </Alert>
      )}
      
      <Paper
        elevation={4}
        sx={{
          p: { xs: 2, sm: 3 },
          borderRadius: 3,
          mb: 4,
          transition: 'all 0.3s ease'
        }}
      >
        <Box sx={{ position: 'relative' }}>
          <TextField
            multiline
            fullWidth
            rows={5}
            placeholder="Enter English text here..."
            value={sourceText}
            onChange={(e) => setSourceText(e.target.value)}
            inputRef={sourceTextRef}
            variant="outlined"
            InputProps={{
              sx: { 
                borderRadius: 2,
                fontSize: '1rem',
                lineHeight: 1.5
              }
            }}
          />
          
          <Box 
            sx={{ 
              position: 'absolute', 
              bottom: 10, 
              right: 10,
              display: 'flex',
              gap: 1
            }}
          >
            <Tooltip title={isRecording ? "Stop Recording" : "Start Voice Input"}>
              <IconButton 
                color={isRecording ? "error" : "primary"}
                onClick={toggleSpeechRecognition}
                sx={{ 
                  bgcolor: isRecording ? 'rgba(255, 0, 0, 0.1)' : 'rgba(138, 43, 226, 0.1)'
                }}
              >
                <Mic size={20} />
              </IconButton>
            </Tooltip>
            
            <Tooltip title="Clear Text">
              <span> {/* Added span wrapper for disabled button */}
                <IconButton
                  color="inherit"
                  onClick={resetTranslation}
                  disabled={!sourceText}
                >
                  <RotateCcw size={20} />
                </IconButton>
              </span>
            </Tooltip>
          </Box>
        </Box>
        
        <Box 
          sx={{ 
            display: 'flex',
            justifyContent: 'center',
            my: 2
          }}
        >
          <Button
            variant="contained"
            color="primary"
            size="large"
            disabled={loading || !sourceText.trim()}
            onClick={handleTranslate}
            sx={{ 
              py: 1.5,
              px: 4,
              borderRadius: 2,
              fontWeight: 600,
              minWidth: 180,
              '&:hover': {
                transform: 'translateY(-2px)',
                boxShadow: '0 6px 10px rgba(138, 43, 226, 0.25)'
              },
              transition: 'all 0.2s ease'
            }}
          >
            {loading ? (
              <CircularProgress size={24} color="inherit" />
            ) : (
              'Translate'
            )}
          </Button>
        </Box>
        
        <Divider sx={{ my: 2 }}>
          <Typography variant="body2" color="text.secondary">
            TRANSLATED TEXT
          </Typography>
        </Divider>
        
        <Box 
          sx={{
            p: 2,
            borderRadius: 2,
            bgcolor: 'background.default',
            minHeight: 120,
            position: 'relative'
          }}
        >
          {translatedText ? (
            <>
              <Typography 
                variant="body1" 
                sx={{ 
                  whiteSpace: 'pre-wrap',
                  fontFamily: '"Noto Sans Telugu", sans-serif',
                  lineHeight: 1.6
                }}
              >
                {translatedText}
              </Typography>
              
              <Box 
                sx={{ 
                  position: 'absolute', 
                  bottom: 10, 
                  right: 10,
                  display: 'flex',
                  gap: 1
                }}
              >
                <Tooltip title={isPlaying ? "Playing..." : voicesLoaded ? "Listen" : "Loading voices..."}>
                  <span> {/* Added span wrapper for disabled button */}
                    <IconButton 
                      color={isPlaying ? "success" : "primary"} 
                      onClick={speakTranslatedText}
                      disabled={isPlaying || !voicesLoaded || !translatedText}
                    >
                      <Volume2 size={20} />
                    </IconButton>
                  </span>
                </Tooltip>
                
                <Tooltip title="Copy to Clipboard">
                  <IconButton 
                    color="primary"
                    onClick={copyToClipboard}
                  >
                    <Copy size={20} />
                  </IconButton>
                </Tooltip>
              </Box>
            </>
          ) : (
            <Typography 
              variant="body1" 
              color="text.secondary"
              sx={{ 
                textAlign: 'center',
                mt: 3
              }}
            >
              Translated text will appear here
            </Typography>
          )}
        </Box>
      </Paper>
      
      <Snackbar
        open={copySuccess}
        autoHideDuration={3000}
        onClose={handleCopySnackbarClose}
        message="Copied to clipboard!"
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      />
    </Box>
  );
};

export default Home;