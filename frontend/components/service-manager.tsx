"use client";

import { useState, useEffect } from "react";
import { useApi } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { RefreshCw, Play, Square, ExternalLink, AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

interface Service {
  service_id: string;
  model_id: string;
  type: string;
  provider: string;
  container_id: string;
  container_name: string;
  status: "healthy" | "unhealthy";
  container_status: string;
  port: string;
  base_url: string | null;
  api_base: string;
  health: {
    healthy?: boolean;
    error?: string;
    status_code?: number;
    response_time_ms?: number;
  };
  discovered_at: string;
}

export function ServiceManager() {
  const [services, setServices] = useState<Service[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [actionLoading, setActionLoading] = useState<Record<string, boolean>>({});
  const { get, post } = useApi();
  const { toast } = useToast();

  const loadServices = async () => {
    try {
      setRefreshing(true);
      const response = await get("/api/services");
      setServices(response.services || []);
    } catch (error: any) {
      console.error("Failed to load services:", error);
      toast({
        title: "Error",
        description: error.message || "Failed to load services",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadServices();
    // Auto-refresh alle 5 Minuten (300 Sekunden) - REDUCED für minimale CPU-Last
    // Reduced to 10 minutes to minimize backend load
    const interval = setInterval(loadServices, 600000); // 10 Minuten
    return () => clearInterval(interval);
  }, []);

  const handleStart = async (modelId: string) => {
    try {
      setActionLoading((prev) => ({ ...prev, [modelId]: true }));
      await post(`/api/services/start/${modelId}`);
      toast({
        title: "Success",
        description: `Service for model ${modelId} started successfully`,
      });
      // Reload services after a short delay
      setTimeout(loadServices, 2000);
    } catch (error: any) {
      console.error("Failed to start service:", error);
      toast({
        title: "Error",
        description: error.message || "Failed to start service",
        variant: "destructive",
      });
    } finally {
      setActionLoading((prev) => {
        const newState = { ...prev };
        delete newState[modelId];
        return newState;
      });
    }
  };

  const handleStop = async (serviceId: string) => {
    try {
      setActionLoading((prev) => ({ ...prev, [serviceId]: true }));
      await post(`/api/services/stop/${serviceId}`);
      toast({
        title: "Success",
        description: `Service ${serviceId} stopped successfully`,
      });
      // Reload services after a short delay
      setTimeout(loadServices, 2000);
    } catch (error: any) {
      console.error("Failed to stop service:", error);
      toast({
        title: "Error",
        description: error.message || "Failed to stop service",
        variant: "destructive",
      });
    } finally {
      setActionLoading((prev) => {
        const newState = { ...prev };
        delete newState[serviceId];
        return newState;
      });
    }
  };

  const getStatusBadge = (service: Service) => {
    if (service.container_status !== "running") {
      return (
        <Badge variant="outline" className="bg-gray-500/20 text-gray-300">
          Stopped
        </Badge>
      );
    }
    if (service.status === "healthy") {
      return (
        <Badge variant="default" className="bg-green-500/20 text-green-300 border-green-500/30">
          <CheckCircle2 className="h-3 w-3 mr-1" />
          Healthy
        </Badge>
      );
    }
    return (
      <Badge variant="destructive" className="bg-red-500/20 text-red-300 border-red-500/30">
        <AlertCircle className="h-3 w-3 mr-1" />
        Unhealthy
      </Badge>
    );
  };

  const getTypeBadge = (type: string) => {
    const colors: Record<string, string> = {
      llm: "bg-blue-500/20 text-blue-300 border-blue-500/30",
      image: "bg-purple-500/20 text-purple-300 border-purple-500/30",
      custom: "bg-gray-500/20 text-gray-300 border-gray-500/30",
    };
    return (
      <Badge variant="outline" className={colors[type] || colors.custom}>
        {type.toUpperCase()}
      </Badge>
    );
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-8 w-8 animate-spin text-white/50" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-white">Service Management</h2>
          <p className="text-sm text-white/60 mt-1">
            Manage Docker-based AI services (LLM, Image Generation, etc.)
          </p>
        </div>
        <Button
          onClick={loadServices}
          disabled={refreshing}
          variant="outline"
          className="bg-white/5 border-white/20 text-white hover:bg-white/10"
        >
          <RefreshCw className={`h-4 w-4 mr-2 ${refreshing ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </div>

      {/* Services Table */}
      {services.length === 0 ? (
        <Card className="bg-white/5 border-white/20">
          <CardContent className="p-8 text-center">
            <AlertCircle className="h-12 w-12 text-white/30 mx-auto mb-4" />
            <p className="text-white/60">No services discovered</p>
            <p className="text-sm text-white/40 mt-2">
              Start a model from the Models page to see it here
            </p>
          </CardContent>
        </Card>
      ) : (
        <Card className="bg-white/5 border-white/20">
          <CardHeader>
            <CardTitle className="text-white">Discovered Services ({services.length})</CardTitle>
            <CardDescription className="text-white/60">
              Services discovered via Docker labels (lb.ai.service=true)
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="border-white/10">
                    <TableHead className="text-white/80">Service ID</TableHead>
                    <TableHead className="text-white/80">Model</TableHead>
                    <TableHead className="text-white/80">Type</TableHead>
                    <TableHead className="text-white/80">Provider</TableHead>
                    <TableHead className="text-white/80">Port</TableHead>
                    <TableHead className="text-white/80">Status</TableHead>
                    <TableHead className="text-white/80">Health</TableHead>
                    <TableHead className="text-white/80">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {services.map((service) => (
                    <TableRow key={service.service_id} className="border-white/10">
                      <TableCell className="text-white/90 font-mono text-xs">
                        {service.service_id}
                      </TableCell>
                      <TableCell className="text-white/90">{service.model_id}</TableCell>
                      <TableCell>{getTypeBadge(service.type)}</TableCell>
                      <TableCell className="text-white/70 text-sm">{service.provider}</TableCell>
                      <TableCell className="text-white/70 font-mono text-sm">
                        {service.port || "N/A"}
                      </TableCell>
                      <TableCell>{getStatusBadge(service)}</TableCell>
                      <TableCell>
                        {service.health.healthy ? (
                          <span className="text-green-300 text-sm">
                            {service.health.response_time_ms
                              ? `${Math.round(service.health.response_time_ms)}ms`
                              : "OK"}
                          </span>
                        ) : (
                          <span className="text-red-300 text-sm">
                            {service.health.error || "Error"}
                          </span>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          {service.container_status === "running" ? (
                            <Button
                              size="sm"
                              variant="destructive"
                              onClick={() => handleStop(service.service_id)}
                              disabled={actionLoading[service.service_id]}
                              className="h-7"
                            >
                              {actionLoading[service.service_id] ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <>
                                  <Square className="h-3 w-3 mr-1" />
                                  Stop
                                </>
                              )}
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              variant="default"
                              onClick={() => handleStart(service.model_id)}
                              disabled={actionLoading[service.model_id]}
                              className="h-7 bg-green-500/20 text-green-300 border-green-500/30 hover:bg-green-500/30"
                            >
                              {actionLoading[service.model_id] ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <>
                                  <Play className="h-3 w-3 mr-1" />
                                  Start
                                </>
                              )}
                            </Button>
                          )}
                          {service.base_url && (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => window.open(service.base_url!, "_blank")}
                              className="h-7 text-white/60 hover:text-white"
                            >
                              <ExternalLink className="h-3 w-3" />
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Info Card */}
      <Card className="bg-white/5 border-white/20">
        <CardHeader>
          <CardTitle className="text-white text-sm">How it works</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-white/60 space-y-2">
          <p>
            Services are automatically discovered via Docker container labels:
          </p>
          <ul className="list-disc list-inside space-y-1 ml-2">
            <li>
              <code className="text-white/80">lb.ai.service=true</code> - Marks container as a service
            </li>
            <li>
              <code className="text-white/80">lb.ai.type=llm|image|custom</code> - Service type
            </li>
            <li>
              <code className="text-white/80">lb.ai.model_id=&lt;id&gt;</code> - Model identifier
            </li>
            <li>
              <code className="text-white/80">lb.ai.port=&lt;port&gt;</code> - Service port
            </li>
          </ul>
          <p className="mt-2">
            Health checks are performed automatically every 10 seconds.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

