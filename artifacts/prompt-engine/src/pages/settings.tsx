import { useState, useEffect } from 'react';
import { useGetSettings, useUpdateSettings, getGetSettingsQueryKey } from '@workspace/api-client-react';
import { useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ArrowLeft, Check, Zap, Brain, Sparkles, AlertCircle, type LucideIcon } from 'lucide-react';
import { Link } from 'wouter';
import { useToast } from '@/hooks/use-toast';

type ModelOption = {
  value: string;
  label: string;
  description: string;
  icon: LucideIcon;
  recommended?: boolean;
};

// Every model is reached through OpenRouter, so a single API key covers all
// vendors. Slugs follow OpenRouter's `vendor/model` naming.
const modelOptions: { group: string; models: ModelOption[] }[] = [
  {
    group: 'Google',
    models: [
      { value: 'google/gemini-2.5-flash', label: 'Gemini 2.5 Flash', description: 'Fast, cheap and strong — great default', icon: Zap, recommended: true },
      { value: 'google/gemini-2.5-pro', label: 'Gemini 2.5 Pro', description: 'Deeper reasoning for harder prompts', icon: Sparkles },
    ],
  },
  {
    group: 'OpenAI',
    models: [
      { value: 'openai/gpt-5', label: 'GPT-5', description: 'Flagship general-purpose model', icon: Brain },
      { value: 'openai/gpt-5-mini', label: 'GPT-5 mini', description: 'Cheaper and faster, high volume', icon: Zap },
    ],
  },
  {
    group: 'Anthropic',
    models: [
      { value: 'anthropic/claude-sonnet-4.5', label: 'Claude Sonnet 4.5', description: 'Excellent writing and long-form reasoning', icon: Sparkles },
    ],
  },
  {
    group: 'Others',
    models: [
      { value: 'deepseek/deepseek-chat', label: 'DeepSeek Chat', description: 'Very cheap, solid general quality', icon: Zap },
      { value: 'meta-llama/llama-3.3-70b-instruct', label: 'Llama 3.3 70B', description: 'Open-weight all-rounder', icon: Brain },
    ],
  },
];

const allModels = modelOptions.flatMap((g) => g.models);
const DEFAULT_MODEL = 'google/gemini-2.5-flash';

export default function Settings() {
  const { data: settings, isLoading } = useGetSettings();
  const updateSettings = useUpdateSettings();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [model, setModel] = useState(DEFAULT_MODEL);
  const [customModel, setCustomModel] = useState('');

  useEffect(() => {
    if (settings) {
      if (allModels.some((m) => m.value === settings.model)) {
        setModel(settings.model);
        setCustomModel('');
      } else {
        setCustomModel(settings.model);
      }
    }
  }, [settings]);

  const activeModel = customModel.trim() || model;
  const selectedModel = allModels.find((m) => m.value === activeModel);

  const handleSave = () => {
    if (!activeModel) return;
    updateSettings.mutate(
      { data: { model: activeModel } },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getGetSettingsQueryKey() });
          toast({ title: 'Settings saved', description: 'Model updated successfully.' });
        },
        onError: () => {
          toast({ title: 'Failed to save settings', description: 'Please try again.', variant: 'destructive' });
        },
      }
    );
  };

  if (isLoading) {
    return (
      <div className="min-h-[100dvh] bg-background">
        <div className="max-w-2xl mx-auto px-6 py-12">
          <div className="animate-pulse space-y-6">
            <div className="h-8 w-48 bg-muted rounded" />
            <div className="h-64 bg-muted rounded" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] bg-background">
      <div className="max-w-2xl mx-auto px-6 py-12">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground mb-8 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to sessions
        </Link>

        <div className="mb-8">
          <h1 className="text-3xl font-bold text-foreground mb-2">Settings</h1>
          <p className="text-muted-foreground">Choose your AI model for prompt generation</p>
        </div>

        <div className="space-y-4">
          {/* AI Status */}
          <div className="bg-card border border-card-border rounded-lg p-6">
            <h2 className="text-sm font-semibold text-foreground mb-4 uppercase tracking-wider">AI Connection</h2>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-md bg-muted flex items-center justify-center">
                  <span className="text-xs font-bold text-foreground">OR</span>
                </div>
                <div>
                  <p className="text-sm font-medium text-foreground">OpenRouter</p>
                  <p className="text-xs text-muted-foreground">One key, every model vendor</p>
                </div>
              </div>
              {settings?.hasApiKey ? (
                <div className="flex items-center gap-1.5 text-xs text-green-500 font-medium">
                  <Check className="w-3.5 h-3.5" />
                  Connected
                </div>
              ) : (
                <div className="flex items-center gap-1.5 text-xs text-amber-500 font-medium">
                  <AlertCircle className="w-3.5 h-3.5" />
                  No API key
                </div>
              )}
            </div>
            {!settings?.hasApiKey && (
              <p className="text-xs text-muted-foreground mt-3">
                Add an <code className="text-foreground">OPENROUTER_API_KEY</code> to the app&apos;s secrets to enable
                generation. Get one at openrouter.ai/keys.
              </p>
            )}
          </div>

          {/* Model Selection */}
          <div className="bg-card border border-card-border rounded-lg p-6">
            <h2 className="text-sm font-semibold text-foreground mb-4 uppercase tracking-wider">Active Model</h2>

            <div className="space-y-3">
              <div>
                <Label htmlFor="model" className="sr-only">Model</Label>
                <Select value={model} onValueChange={setModel}>
                  <SelectTrigger id="model" data-testid="select-model" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {modelOptions.map((group) => (
                      <div key={group.group}>
                        <div className="px-2 py-1.5 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                          {group.group}
                        </div>
                        {group.models.map((option) => (
                          <SelectItem key={option.value} value={option.value}>
                            <div className="flex items-center gap-2">
                              <span>{option.label}</span>
                              {option.recommended && (
                                <span className="text-xs bg-primary/10 text-primary px-1.5 py-0.5 rounded font-medium">
                                  Recommended
                                </span>
                              )}
                            </div>
                          </SelectItem>
                        ))}
                      </div>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label htmlFor="custom-model" className="text-xs text-muted-foreground">
                  Or any other OpenRouter model id
                </Label>
                <Input
                  id="custom-model"
                  data-testid="input-custom-model"
                  className="mt-1.5"
                  placeholder="e.g. x-ai/grok-4"
                  value={customModel}
                  onChange={(e) => setCustomModel(e.target.value)}
                />
              </div>

              {selectedModel && !customModel.trim() && (
                <div className="flex items-start gap-3 p-3 rounded-md bg-muted/50 border border-border">
                  <selectedModel.icon className="w-4 h-4 text-primary mt-0.5 shrink-0" />
                  <div>
                    <p className="text-sm font-medium text-foreground">{selectedModel.label}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">{selectedModel.description}</p>
                  </div>
                </div>
              )}

              {customModel.trim() && (
                <div className="flex items-start gap-3 p-3 rounded-md bg-muted/50 border border-border">
                  <Sparkles className="w-4 h-4 text-primary mt-0.5 shrink-0" />
                  <div>
                    <p className="text-sm font-medium text-foreground">{customModel.trim()}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Custom OpenRouter model id — the picker above is ignored while this is filled in.
                    </p>
                  </div>
                </div>
              )}
            </div>

            <div className="mt-6">
              <Button
                onClick={handleSave}
                disabled={updateSettings.isPending || !activeModel}
                className="w-full"
                size="lg"
                data-testid="button-save-settings"
              >
                {updateSettings.isPending ? 'Saving...' : 'Save Model'}
              </Button>
            </div>
          </div>

          <p className="text-xs text-muted-foreground text-center px-4">
            All models run through OpenRouter using your own API key — pick any model, from any vendor, with one key.
          </p>
        </div>
      </div>
    </div>
  );
}
