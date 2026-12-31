/// <reference types="mocha" />
import * as assert from 'assert';
import axios, { AxiosRequestConfig } from 'axios';
import { suite, test, teardown } from 'mocha';
import type { Application } from '../../application';
import { getProviderHeaders, OPENAI_COMP_PROVIDERS, OpenAiProvidersKeys } from '../../constants';
import { LlamaChatModelProvider } from '../../llama-chat-model-provider';
import { LlamaServer } from '../../llama-server';
import { LlmModel } from '../../types';

suite('Provider specific request headers', () => {
    const originalPost = axios.post;

    teardown(() => {
        axios.post = originalPost;
    });

    const sentHeaders = async (endpoint: string) => {
        const model = { name: 'm', aiModel: 'm', endpoint, isKeyRequired: true } as LlmModel;
        const app = {
            configuration: { ai_model: '', endpoint_chat: '', endpoint_tools: '', endpoint_embeddings: '' },
            persistence: { getApiKey: () => 'key' },
            isChatModelSelected: () => true,
            getChatModel: () => model,
            getToolsModel: () => model,
            getEmbeddingsModel: () => model,
            logger: { addEventLog() {} },
        } as unknown as Application;
        const server = new LlamaServer(app);
        let embeddings: AxiosRequestConfig | undefined;
        axios.post = (async (_url: string, _data: unknown, config: AxiosRequestConfig) => {
            embeddings = config;
            return { data: {} };
        }) as typeof axios.post;
        await server.getEmbeddings('text');
        return {
            agent: server.getToolsRequestDetailsFor(model).requestConfig?.headers,
            chat: (server as any).getChatModelProperties().requestConfig.headers,
            embeddings: embeddings?.headers,
            languageModel: (LlamaChatModelProvider.prototype as any).getChatRequestDetails.call({ app }).requestConfig.headers,
        };
    };

    for (const key of [OpenAiProvidersKeys.EUrouter, OpenAiProvidersKeys.OpenRouter]) {
        test(`adds only the headers of ${key} to its model requests`, async () => {
            const endpoint = OPENAI_COMP_PROVIDERS[key];
            const expected = {
                Authorization: 'Bearer key',
                'Content-Type': 'application/json',
                ...getProviderHeaders(endpoint),
            };
            assert.strictEqual('X-EUrouter-Title' in expected, key === OpenAiProvidersKeys.EUrouter);
            for (const [request, headers] of Object.entries(await sentHeaders(endpoint))) {
                assert.deepStrictEqual(headers, expected, request);
            }
        });
    }
});
