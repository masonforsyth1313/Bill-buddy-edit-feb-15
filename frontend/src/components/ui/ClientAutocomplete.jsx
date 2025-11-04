import React, { useState, useEffect, useRef } from 'react';
import { Command, CommandInput, CommandList, CommandEmpty, CommandGroup, CommandItem } from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Users, Building, Mail, Check, ChevronsUpDown } from 'lucide-react';
import { cn } from '@/lib/utils';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

const ClientAutocomplete = ({ 
  value, 
  onChange, 
  onSelect, 
  placeholder = "Search clients...", 
  className = "",
  disabled = false,
  mode = "select" // "select" or "input"
}) => {
  const [open, setOpen] = useState(false);
  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searchValue, setSearchValue] = useState(value || "");
  const inputRef = useRef(null);

  // Debounced search
  useEffect(() => {
    const timeoutId = setTimeout(() => {
      if (searchValue.length > 0) {
        searchClients(searchValue);
      } else {
        setClients([]);
      }
    }, 300);

    return () => clearTimeout(timeoutId);
  }, [searchValue]);

  const searchClients = async (query) => {
    if (query.length < 2) {
      setClients([]);
      return;
    }

    setLoading(true);
    try {
      const response = await fetch(`${API}/clients/search?q=${encodeURIComponent(query)}&sort_by=name`);
      if (response.ok) {
        const data = await response.json();
        setClients(data);
      }
    } catch (error) {
      console.error('Error searching clients:', error);
    } finally {
      setLoading(false);
    }
  };

  const getClientDisplayName = (client) => {
    return client.display_name || client.full_name || `${client.first_name || ''} ${client.last_name || ''}`.trim() || client.name || 'Unknown Client';
  };

  const handleSelect = (client) => {
    const displayName = getClientDisplayName(client);
    if (mode === "select") {
      setSearchValue(displayName);
      onChange?.(client.id);
      onSelect?.(client);
      setOpen(false);
    } else {
      // For input mode, just fill in the name
      setSearchValue(displayName);
      onChange?.(client.id);
      onSelect?.(client);
    }
  };

  const handleInputChange = (newValue) => {
    setSearchValue(newValue);
    if (!open && newValue.length > 0) {
      setOpen(true);
    }
  };

  const selectedClient = clients.find(c => c.id === value);

  if (mode === "input") {
    return (
      <Popover open={open && searchValue.length > 1} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <div className="relative">
            <input
              ref={inputRef}
              type="text"
              value={searchValue}
              onChange={(e) => handleInputChange(e.target.value)}
              placeholder={placeholder}
              disabled={disabled}
              className={cn(
                "flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50",
                className
              )}
              onFocus={() => {
                if (searchValue.length > 1) setOpen(true);
              }}
            />
          </div>
        </PopoverTrigger>
        <PopoverContent className="w-full p-0" align="start">
          <Command>
            <CommandList>
              {loading ? (
                <div className="p-4 text-sm text-muted-foreground">Searching clients...</div>
              ) : clients.length === 0 && searchValue.length > 1 ? (
                <CommandEmpty>
                  <div className="p-4 text-center">
                    <p className="text-sm text-muted-foreground">No clients found</p>
                    <p className="text-xs text-muted-foreground mt-1">
                      Try searching by name, company, or email
                    </p>
                  </div>
                </CommandEmpty>
              ) : (
                <CommandGroup>
                  {clients.slice(0, 8).map((client) => (
                    <CommandItem
                      key={client.id}
                      value={getClientDisplayName(client)}
                      onSelect={() => handleSelect(client)}
                      className="flex items-center justify-between cursor-pointer"
                    >
                      <div className="flex items-center space-x-3 flex-1">
                        <div className="flex-shrink-0">
                          {client.business_name ? (
                            <Building className="h-4 w-4 text-blue-500" />
                          ) : (
                            <Users className="h-4 w-4 text-gray-500" />
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="font-medium truncate">
                            {getClientDisplayName(client)}
                          </div>
                          {client.business_name && (
                            <div className="text-xs text-muted-foreground truncate">
                              {client.business_name}
                            </div>
                          )}
                          {client.email && (
                            <div className="flex items-center text-xs text-muted-foreground mt-1">
                              <Mail className="h-3 w-3 mr-1" />
                              {client.email}
                            </div>
                          )}
                        </div>
                      </div>
                    </CommandItem>
                  ))}
                </CommandGroup>
              )}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    );
  }

  // Select mode (combobox style)
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={open}
          disabled={disabled}
          className={cn("justify-between", className)}
        >
          <div className="flex items-center space-x-2 flex-1 text-left">
            {selectedClient ? (
              <>
                <div className="flex-shrink-0">
                  {selectedClient.business_name ? (
                    <Building className="h-4 w-4 text-blue-500" />
                  ) : (
                    <Users className="h-4 w-4 text-gray-500" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="truncate">{getClientDisplayName(selectedClient)}</div>
                  {selectedClient.business_name && (
                    <div className="text-xs text-muted-foreground truncate">
                      {selectedClient.business_name}
                    </div>
                  )}
                </div>
              </>
            ) : (
              <span className="text-muted-foreground">{placeholder}</span>
            )}
          </div>
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-full p-0">
        <Command>
          <CommandInput 
            placeholder={placeholder}
            value={searchValue}
            onValueChange={handleInputChange}
          />
          <CommandList>
            {loading ? (
              <div className="p-4 text-sm text-muted-foreground">Searching clients...</div>
            ) : clients.length === 0 && searchValue.length > 1 ? (
              <CommandEmpty>
                <div className="p-4 text-center">
                  <p className="text-sm text-muted-foreground">No clients found</p>
                </div>
              </CommandEmpty>
            ) : (
              <CommandGroup>
                {clients.slice(0, 25).map((client) => (
                  <CommandItem
                    key={client.id}
                    value={getClientDisplayName(client)}
                    onSelect={() => handleSelect(client)}
                  >
                    <div className="flex items-center justify-between w-full">
                      <div className="flex items-center space-x-3 flex-1">
                        <div className="flex-shrink-0">
                          {client.business_name ? (
                            <Building className="h-4 w-4 text-blue-500" />
                          ) : (
                            <Users className="h-4 w-4 text-gray-500" />
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="font-medium truncate">
                            {getClientDisplayName(client)}
                          </div>
                          {client.business_name && (
                            <div className="text-xs text-muted-foreground truncate">
                              {client.business_name}
                            </div>
                          )}
                          {client.email && (
                            <div className="flex items-center text-xs text-muted-foreground mt-1">
                              <Mail className="h-3 w-3 mr-1" />
                              {client.email}
                            </div>
                          )}
                        </div>
                      </div>
                      <Check
                        className={cn(
                          "ml-auto h-4 w-4",
                          selectedClient?.id === client.id ? "opacity-100" : "opacity-0"
                        )}
                      />
                    </div>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
};

export default ClientAutocomplete;