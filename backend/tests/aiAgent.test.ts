import { describe, expect, it, vi } from 'vitest';

// Las herramientas se prueban aparte; aquí validamos el bucle de function calling.
const executeTool = vi.fn();
vi.mock('../src/services/aiTools.js', () => ({
  TOOL_DECLARATIONS: [],
  executeTool: (...args: unknown[]) => executeTool(...args),
}));

const { runAgent } = await import('../src/services/aiAgent.js');

describe('runAgent · bucle de function calling', () => {
  it('ejecuta las herramientas pedidas y devuelve el texto final, la cotización y la traza', async () => {
    executeTool.mockResolvedValue({ result: { status: 'created' }, quote: { code: 'COT-2026-020' } });
    const callModel = vi
      .fn()
      .mockResolvedValueOnce({
        id: 'i1',
        steps: [{ type: 'function_call', id: 'c1', name: 'create_quote_draft', arguments: { customer_hint: 'Minera' } }],
      })
      .mockResolvedValueOnce({ id: 'i2', output_text: 'Cotización COT-2026-020 lista.' });

    const result = await runAgent({ message: 'cotiza', channel: 'ai_assistant' }, callModel);

    expect(executeTool).toHaveBeenCalledWith('create_quote_draft', { customer_hint: 'Minera' }, { source: 'ai_assistant' });
    const second = callModel.mock.calls[1]![0];
    expect(second.previous_interaction_id).toBe('i1');
    expect(second.input).toEqual([
      expect.objectContaining({ type: 'function_result', call_id: 'c1', name: 'create_quote_draft', is_error: false }),
    ]);
    expect(result).toMatchObject({ reply: 'Cotización COT-2026-020 lista.', interactionId: 'i2', quote: { code: 'COT-2026-020' } });
    expect(result.toolCalls).toEqual([expect.objectContaining({ tool: 'create_quote_draft', ok: true })]);
  });

  it('traduce la cuota agotada de Gemini a 429 con mensaje claro', async () => {
    const callModel = vi.fn().mockRejectedValue(Object.assign(new Error('quota'), { status: 429 }));
    await expect(runAgent({ message: 'hola', channel: 'ai_assistant' }, callModel)).rejects.toMatchObject({
      status: 429,
      code: 'AI_QUOTA',
    });
  });

  it('añade el estilo WhatsApp al prompt del sistema en ese canal', async () => {
    const callModel = vi.fn().mockResolvedValue({ id: 'i1', output_text: 'Hola' });
    await runAgent({ message: 'hola', channel: 'whatsapp_sim' }, callModel);
    expect(callModel.mock.calls[0]![0].system_instruction).toContain('Canal actual: WhatsApp');
  });
});
